pragma ComponentBehavior: Bound
import QtQuick

QtObject {
  id: paste
  property Item target: null
  property int sequence: 0
  property int requestId: 0
  property int limit: 0

  function begin(field, maxLength) {
    if (!field.activeFocus) return 0
    paste.limit = maxLength
    paste.requestId = ++paste.sequence
    paste.target = field
    return paste.requestId
  }

  function cancel() {
    paste.target = null
    paste.requestId = 0
  }

  function apply(id, value) {
    if (!paste.target || id !== paste.requestId) return
    var field = paste.target
    paste.cancel()
    if (!field.activeFocus) return

    var start = field.selectionStart
    var end = field.selectionEnd
    var text = String(value || "").slice(0, Math.max(0, paste.limit - field.text.length + end - start))
    field.remove(start, end)
    field.insert(start, text)
  }

  property Connections editChanges: Connections {
    target: paste.target
    function onActiveFocusChanged() { paste.cancel() }
    function onTextChanged() { paste.cancel() }
    function onSelectionStartChanged() { paste.cancel() }
    function onSelectionEndChanged() { paste.cancel() }
    function onCursorPositionChanged() { paste.cancel() }
  }
}
