---
name: react-19
description: Use when:
---



# React 19 Expert

## When to Use This Skill

Use when:
- Working with React 19 features in Next.js 16
- Implementing Actions and Server Actions
- Using new hooks: use(), useActionState, useOptimistic
- Setting up React Compiler
- Understanding React Server Components
- Working with Suspense and transitions

## What's New in React 19

React 19 introduces powerful features for building modern web apps:

| Feature | Description |
|---------|-------------|
| **Actions** | Simplified form handling and mutations |
| `use()` Hook | Read Promises and Context conditionally |
| `useActionState` | Track action state with pending/error states |
| `useOptimistic` | Show instant feedback for async actions |
| **React Compiler** | Automatic optimization without useMemo/useCallback |
| **Server Components** | Render components on the server |
| **Improved Suspense** | Better loading states and transitions |

## Actions

Actions simplify form handling and data mutations:

### Basic Action

```tsx
// Action function
async function updateName(name: string) {
  "use server" // Server Action
  await db.user.update({ where: { id: 1 }, data: { name } })
}

// Component using action
function UpdateNameForm() {
  return (
    <form action={updateName}>
      <input name="name" required />
      <button type="submit">Update</button>
    </form>
  )
}
```

### Actions with useActionState

```tsx
"use client"

import { useActionState } from "react"

// Action that returns state
async function submitForm(prevState: any, formData: FormData) {
  "use server"
  
  const email = formData.get("email") as string
  
  try {
    await db.user.create({ data: { email } })
    return { success: true, message: "User created!" }
  } catch (error) {
    return { success: false, message: "Email already exists" }
  }
}

export function SignupForm() {
  const [state, formAction, isPending] = useActionState(submitForm, {
    success: false,
    message: "",
  })
  
  return (
    <form action={formAction}>
      <input 
        name="email" 
        type="email" 
        required 
        disabled={isPending}
      />
      <button type="submit" disabled={isPending}>
        {isPending ? "Creating..." : "Sign Up"}
      </button>
      {state.message && (
        <p className={state.success ? "text-green-600" : "text-red-600"}>
          {state.message}
        </p>
      )}
    </form>
  )
}
```

### Pending State During Navigation

```tsx
import { useFormStatus } from "react-dom"

function SubmitButton() {
  const { pending } = useFormStatus()
  
  return (
    <button type="submit" disabled={pending}>
      {pending ? "Submitting..." : "Submit"}
    </button>
  )
}
```

## The use() Hook

The `use()` hook can read Promises and Context conditionally:

### Reading Promises

```tsx
// Start fetching immediately
const commentsPromise = fetchComments(postId)

function Comments() {
  // Suspend until promise resolves
  const comments = use(commentsPromise)
  
  return (
    <ul>
      {comments.map(comment => (
        <li key={comment.id}>{comment.text}</li>
      ))}
    </ul>
  )
}

// In parent with Suspense
function Post() {
  return (
    <Suspense fallback={<CommentsSkeleton />}>
      <Comments />
    </Suspense>
  )
}
```

### Reading Context Conditionally

```tsx
function Header({ showUser }) {
  if (showUser) {
    // Can use Context inside condition!
    const user = use(UserContext)
    return <header>Hello {user.name}</header>
  }
  return <header>Welcome</header>
}
```

Compare to old `useContext` which must be called unconditionally:

```tsx
// ❌ Old way - hook rules apply
function Header({ showUser }) {
  const user = useContext(UserContext) // Always called
  return <header>{showUser ? `Hello ${user.name}` : "Welcome"}</header>
}

// ✅ New way - conditional with use()
function Header({ showUser }) {
  if (showUser) {
    const user = use(UserContext)
    return <header>Hello {user.name}</header>
  }
  return <header>Welcome</header>
}
```

### Combining with Suspense

```tsx
import { Suspense, use } from "react"

function UserProfile({ userPromise }) {
  const user = use(userPromise)
  
  return (
    <div>
      <h1>{user.name}</h1>
      <img src={user.avatar} alt={user.name} />
    </div>
  )
}

function App() {
  const userPromise = fetchUser()
  
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <UserProfile userPromise={userPromise} />
    </Suspense>
  )
}
```

## useOptimistic Hook

Show instant feedback while async actions complete:

```tsx
"use client"

import { useOptimistic, useState } from "react"

interface Message {
  id: string
  text: string
  sending?: boolean
}

export function Chat({ messages }: { messages: Message[] }) {
  const [optimisticMessages, addOptimisticMessage] = useOptimistic(
    messages,
    (state, newMessage: Message) => [
      ...state,
      { ...newMessage, sending: true }
    ]
  )
  
  async function sendMessage(formData: FormData) {
    const text = formData.get("message") as string
    const tempId = Date.now().toString()
    
    // Show immediately
    addOptimisticMessage({ id: tempId, text })
    
    // Actually send
    await api.sendMessage(text)
  }
  
  return (
    <div>
      {optimisticMessages.map(msg => (
        <div 
          key={msg.id} 
          style={{ opacity: msg.sending ? 0.5 : 1 }}
        >
          {msg.text}
          {msg.sending && <span> (sending...)</span>}
        </div>
      ))}
      
      <form action={sendMessage}>
        <input name="message" required />
        <button type="submit">Send</button>
      </form>
    </div>
  )
}
```

## React Compiler

React Compiler automatically optimizes your components:

### Enabling React Compiler

```typescript
// next.config.ts
const nextConfig = {
  experimental: {
    reactCompiler: true,
  },
}

export default nextConfig
```

### What It Does

Before React Compiler:
```tsx
"use client"

import { useMemo, useCallback } from "react"

function ExpensiveComponent({ items, onSelect }) {
  // Manual memoization
  const processedItems = useMemo(
    () => items.map(process),
    [items]
  )
  
  const handleClick = useCallback(
    (id) => onSelect(id),
    [onSelect]
  )
  
  return <List items={processedItems} onClick={handleClick} />
}
```

After React Compiler (automatic):
```tsx
"use client"

// No hooks needed - compiler handles optimization!
function ExpensiveComponent({ items, onSelect }) {
  const processedItems = items.map(process)
  
  return <List items={processedItems} onClick={onSelect} />
}
```

### When You Still Need Hooks

Even with React Compiler, some cases need manual optimization:

```tsx
// External dependencies
const memoizedData = useMemo(() => {
  return expensiveLibrary.process(data)
}, [data])

// Debouncing/throttling
const debouncedSearch = useMemo(
  () => debounce(handleSearch, 300),
  [handleSearch]
)
```

## Server Components

React Server Components run on the server and send only HTML:

### Server Component (Default)

```tsx
// app/page.tsx - Server Component by default
import { prisma } from "@/lib/prisma"

export default async function Page() {
  // Direct database access
  const posts = await prisma.post.findMany()
  
  return (
    <ul>
      {posts.map(post => (
        <li key={post.id}>{post.title}</li>
      ))}
    </ul>
  )
}
```

### Client Component

```tsx
"use client"

import { useState } from "react"

export function Counter() {
  const [count, setCount] = useState(0)
  
  return (
    <button onClick={() => setCount(c => c + 1)}>
      Count: {count}
    </button>
  )
}
```

### Composition Pattern

```tsx
// Server Component
import { Counter } from "./counter"

export default async function Page() {
  const data = await fetchData()
  
  return (
    <div>
      {/* Server-rendered content */}
      <h1>{data.title}</h1>
      
      {/* Client component for interactivity */}
      <Counter initialValue={data.initialCount} />
    </div>
  )
}
```

## Suspense and Transitions

### Basic Suspense

```tsx
import { Suspense } from "react"

function App() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <UserProfile userId={1} />
    </Suspense>
  )
}
```

### Nested Suspense

```tsx
function Page() {
  return (
    <Suspense fallback={<HeaderSkeleton />}>
      <Header />
      
      <Suspense fallback={<ContentSkeleton />}>
        <Content />
        
        <Suspense fallback={<CommentsSkeleton />}>
          <Comments />
        </Suspense>
      </Suspense>
    </Suspense>
  )
}
```

### useTransition for Non-Urgent Updates

```tsx
"use client"

import { useState, useTransition } from "react"

export function TabContainer() {
  const [activeTab, setActiveTab] = useState("home")
  const [isPending, startTransition] = useTransition()
  
  function switchTab(tab: string) {
    startTransition(() => {
      setActiveTab(tab)
    })
  }
  
  return (
    <div>
      <div className="tabs">
        <button onClick={() => switchTab("home")}>Home</button>
        <button onClick={() => switchTab("about")}>About</button>
      </div>
      
      {isPending && <div className="loading">Loading...</div>}
      
      <div style={{ opacity: isPending ? 0.7 : 1 }}>
        {activeTab === "home" && <HomeContent />}
        {activeTab === "about" && <AboutContent />}
      </div>
    </div>
  )
}
```

### Form Transitions

```tsx
"use client"

import { useTransition } from "react"

export function UpdateButton() {
  const [isPending, startTransition] = useTransition()
  
  return (
    <button
      disabled={isPending}
      onClick={() => startTransition(() => updateDatabase())}
    >
      {isPending ? "Updating..." : "Update"}
    </button>
  )
}
```

## Ref as Prop

In React 19, `ref` can be passed as a regular prop:

```tsx
// Old way - forwardRef
const Input = React.forwardRef(function Input(props, ref) {
  return <input ref={ref} {...props} />
})

// New way - ref as prop
function Input({ ref, ...props }) {
  return <input ref={ref} {...props} />
}

// Usage
function Form() {
  const inputRef = useRef(null)
  
  return <Input ref={inputRef} placeholder="Enter name" />
}
```

## Context Improvements

### Context as Provider

```tsx
// Old way
<ThemeContext.Provider value={theme}>
  <App />
</ThemeContext.Provider>

// New way - Context is the Provider
<ThemeContext value={theme}>
  <App />
</ThemeContext>
```

### Simplified Provider Pattern

```tsx
// providers.tsx
export function Providers({ children }) {
  return (
    <ThemeContext value={theme}>
      <UserContext value={user}>
        {children}
      </UserContext>
    </ThemeContext>
  )
}
```

## Error Handling

### Error Boundaries (Client Components)

```tsx
"use client"

import { Component } from "react"

interface Props {
  children: React.ReactNode
  fallback: React.ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }
  
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Error caught:", error, info)
  }
  
  render() {
    if (this.state.hasError) {
      return this.props.fallback
    }
    
    return this.props.children
  }
}
```

### Using Error Boundary

```tsx
import { ErrorBoundary } from "./error-boundary"

function App() {
  return (
    <ErrorBoundary fallback={<ErrorMessage />}>
      <MyComponent />
    </ErrorBoundary>
  )
}
```

## Best Practices

### 1. Prefer Server Components

```tsx
// ✅ Good - Server Component
export default async function Page() {
  const data = await fetchData()
  return <div>{data.content}</div>
}

// ❌ Avoid - Client Component for data fetching
"use client"
export default function Page() {
  const [data, setData] = useState()
  useEffect(() => { fetchData().then(setData) }, [])
  return <div>{data?.content}</div>
}
```

### 2. Use Actions for Mutations

```tsx
// ✅ Good - Server Action
"use server"
export async function deleteItem(id: string) {
  await db.item.delete({ where: { id } })
}

// ❌ Avoid - API route for simple mutations
// app/api/items/[id]/route.ts
export async function DELETE() { ... }
```

### 3. Show Loading States

```tsx
// ✅ Good - useFormStatus
function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button disabled={pending}>
      {pending ? "Saving..." : "Save"}
    </button>
  )
}
```

### 4. Handle Errors Gracefully

```tsx
// ✅ Good - useActionState with error handling
const [state, formAction] = useActionState(action, { error: null })

return (
  <form action={formAction}>
    {state.error && <ErrorAlert message={state.error} />}
    {/* form fields */}
  </form>
)
```

### 5. Use Optimistic UI for Better UX

```tsx
// ✅ Good - Instant feedback
const [optimisticState, addOptimistic] = useOptimistic(state, ...)

// Update UI immediately
addOptimistic(newValue)
// Then actually send to server
await serverAction()
```

## Resources

- React 19 Documentation: https://react.dev
- React Compiler: https://react.dev/learn/react-compiler
- Server Components: https://react.dev/reference/react/use-server
- Actions: https://react.dev/reference/react/useActionState
