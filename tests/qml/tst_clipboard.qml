import QtQuick
import QtQuick.Controls
import QtTest
import "../../plugin/h3man.jarvis"

Item {
  width: 400; height: 300
  property var pastes: []
  TextArea {
    id: area
    width: 200; height: 80
    text: "fixture"; selectByMouse: true
    Keys.priority: Keys.BeforeItem
    Keys.forwardTo: [areaGuard]
    PasteGuard { id: areaGuard; anchors.fill: parent; onPasteRequested: function(primary) { pastes.push(primary) } }
  }
  TextField {
    id: field
    y: 100; width: 200; height: 60
    text: "fixture"; selectByMouse: true
    Keys.priority: Keys.BeforeItem
    Keys.forwardTo: [fieldGuard]
    PasteGuard { id: fieldGuard; anchors.fill: parent; onPasteRequested: function(primary) { pastes.push(primary) } }
  }
  ClipboardPaste { id: clipboardPaste }
  Component { id: replacementField; TextField { text: "replacement" } }
  TestCase {
    name: "BoundedPasteRouting"
    when: windowShown
    function init() {
      clipboardPaste.cancel()
      area.text = "fixture"
      field.text = "fixture"
    }
    function test_cancelledSettingsReplyDoesNotReachChat() {
      field.forceActiveFocus()
      var settingsRequest = clipboardPaste.begin(field, 80)
      clipboardPaste.cancel()
      area.forceActiveFocus()
      var chatRequest = clipboardPaste.begin(area, 80)
      verify(settingsRequest > 0 && chatRequest > settingsRequest)
      clipboardPaste.apply(settingsRequest, "private settings")
      clipboardPaste.apply(undefined, "unmatched reply")
      compare(area.text, "fixture")
      compare(field.text, "fixture")
      compare(clipboardPaste.requestId, chatRequest)
    }
    function test_focusAndEditChangesInvalidateRequest() {
      field.forceActiveFocus()
      var focusRequest = clipboardPaste.begin(field, 80)
      area.forceActiveFocus()
      field.forceActiveFocus()
      clipboardPaste.apply(focusRequest, "stale")
      compare(field.text, "fixture")

      field.select(0, 3)
      var selectionRequest = clipboardPaste.begin(field, 80)
      field.deselect()
      field.select(0, 3)
      clipboardPaste.apply(selectionRequest, "stale")
      compare(field.text, "fixture")

      var editRequest = clipboardPaste.begin(field, 80)
      field.text = "edited"
      field.text = "fixture"
      clipboardPaste.apply(editRequest, "stale")
      compare(field.text, "fixture")
    }
    function test_destroyedFieldCannotReceiveReply() {
      var editor = replacementField.createObject(area.parent)
      editor.forceActiveFocus()
      var request = clipboardPaste.begin(editor, 80)
      verify(request > 0)
      editor.destroy()
      tryCompare(clipboardPaste, "target", null)
      var replacement = createTemporaryObject(replacementField, area.parent)
      replacement.forceActiveFocus()
      clipboardPaste.apply(request, "stale")
      compare(replacement.text, "replacement")
    }
    function test_matchingReplyReplacesSelectionWithinLimit() {
      field.forceActiveFocus()
      field.select(0, 3)
      var request = clipboardPaste.begin(field, 8)
      clipboardPaste.apply(request, "123456")
      compare(field.text, "1234ture")
      clipboardPaste.apply(request, "duplicate")
      compare(field.text, "1234ture")
    }
    function test_routing_data() { return [{tag:"area", editor:area}, {tag:"field", editor:field}] }
    function test_routing(data) {
      pastes = []
      data.editor.forceActiveFocus()
      keyClick(Qt.Key_V, Qt.ControlModifier)
      keyClick(Qt.Key_Insert, Qt.ShiftModifier)
      mouseClick(data.editor, 20, 20, Qt.MiddleButton)
      compare(JSON.stringify(pastes), "[false,false,true]")
      compare(data.editor.text, "fixture")
      mouseClick(data.editor, 20, 20, Qt.RightButton)
      compare(pastes.length, 3)
      mouseClick(data.editor, 20, 20, Qt.LeftButton)
      keyClick(Qt.Key_A, Qt.ControlModifier)
      compare(data.editor.selectedText, "fixture")
    }
  }
}
