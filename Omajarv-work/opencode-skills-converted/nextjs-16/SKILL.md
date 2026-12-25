---
name: nextjs-16
description: Use when:
---



# Next.js 16 Expert

## When to Use This Skill

Use when:
- Creating or modifying Next.js 16 applications
- Working with App Router and Server Components
- Implementing API routes and server actions
- Setting up data fetching patterns
- Configuring Next.js for production
- Working with authentication, middleware, or routing

## What's New in Next.js 16

Next.js 16 brings major improvements:
- **React 19** - New features like Actions, use(), and improved Suspense
- **Turbopack** - Now stable and faster than ever
- **Improved Caching** - Smarter caching strategies
- **Partial Prerendering** - Combining static and dynamic content
- **Server Actions** - Server-side mutations without API routes

## Project Structure

```
my-app/
├── app/                    # App Router (recommended)
│   ├── page.tsx           # Home page (/)
│   ├── layout.tsx         # Root layout
│   ├── loading.tsx        # Loading UI
│   ├── error.tsx          # Error boundary
│   ├── not-found.tsx      # 404 page
│   ├── template.tsx       # Re-mounting layout
│   ├── globals.css        # Global styles
│   └── api/               # API routes
│       └── route.ts
├── components/            # React components
├── lib/                   # Utilities
├── public/                # Static files
├── prisma/                # Database (optional)
├── next.config.ts         # Next.js config
├── package.json
└── tsconfig.json
```

## App Router Fundamentals

### File Conventions

| File | Purpose | Route |
|------|---------|-------|
| `page.tsx` | Page component | The route path |
| `layout.tsx` | Shared UI wrapper | All nested routes |
| `loading.tsx` | Loading state | While data fetches |
| `error.tsx` | Error handling | When errors occur |
| `not-found.tsx` | 404 page | When route doesn't exist |
| `template.tsx` | Re-mounting layout | Fresh state on navigation |
| `route.ts` | API endpoint | HTTP handlers |
| `middleware.ts` | Request interceptors | Before routes match |

### Dynamic Routes

```typescript
// app/blog/[slug]/page.tsx
interface BlogPostPageProps {
  params: Promise<{ slug: string }>
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params
  const post = await getPost(slug)
  
  return (
    <article>
      <h1>{post.title}</h1>
      <div dangerouslySetInnerHTML={{ __html: post.content }} />
    </article>
  )
}
```

### Catch-All Routes

```typescript
// app/docs/[...slug]/page.tsx
// Matches: /docs/getting-started, /docs/api/routes, etc.

interface DocsPageProps {
  params: Promise<{ slug: string[] }>
}

export default async function DocsPage({ params }: DocsPageProps) {
  const { slug } = await params
  // slug is an array: ['getting-started'] or ['api', 'routes']
}
```

## Server Components (Default)

Server Components run on the server and can:
- Access databases directly
- Use Node.js APIs
- Keep secrets on the server
- Reduce JavaScript sent to client

```typescript
// app/users/page.tsx - Server Component by default
import { prisma } from "@/lib/prisma"

export default async function UsersPage() {
  // Direct database access - no API needed!
  const users = await prisma.user.findMany()
  
  return (
    <ul>
      {users.map(user => (
        <li key={user.id}>{user.name}</li>
      ))}
    </ul>
  )
}
```

## Client Components

Use `"use client"` for interactivity:

```typescript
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

### When to Use Client Components

| Use Client Component | Use Server Component |
|---------------------|---------------------|
| useState, useEffect | Static content |
| Event listeners | Database queries |
| Browser APIs | Accessing files |
| Custom hooks | Keeping secrets |
| Animations | SEO-critical content |

## Data Fetching

### Server Components (Recommended)

```typescript
// app/posts/page.tsx
async function getPosts() {
  const res = await fetch('https://api.example.com/posts', {
    next: { revalidate: 3600 } // Revalidate every hour
  })
  if (!res.ok) throw new Error('Failed to fetch')
  return res.json()
}

export default async function PostsPage() {
  const posts = await getPosts()
  
  return (
    <ul>
      {posts.map(post => (
        <li key={post.id}>{post.title}</li>
      ))}
    </ul>
  )
}
```

### Client-Side Fetching

```typescript
"use client"

import useSWR from 'swr'

export function Posts() {
  const { data, error, isLoading } = useSWR(
    '/api/posts',
    (url) => fetch(url).then(r => r.json())
  )
  
  if (isLoading) return <div>Loading...</div>
  if (error) return <div>Error loading posts</div>
  
  return <ul>{data.map(post => <li key={post.id}>{post.title}</li>)}</ul>
}
```

### Using React's `use()` Hook (React 19)

```typescript
import { use } from 'react'

const postsPromise = fetchPosts() // Start fetching immediately

export function Posts() {
  const posts = use(postsPromise) // Suspend until resolved
  return <ul>{posts.map(...)}</ul>
}
```

## Server Actions

Server Actions let you mutate data without creating API routes:

```typescript
// app/actions.ts
"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"

export async function createPost(formData: FormData) {
  const title = formData.get("title") as string
  const content = formData.get("content") as string
  
  await prisma.post.create({
    data: { title, content }
  })
  
  revalidatePath("/posts")
}
```

```typescript
// app/posts/new/page.tsx
import { createPost } from "@/app/actions"

export default function NewPostPage() {
  return (
    <form action={createPost}>
      <input name="title" placeholder="Title" required />
      <textarea name="content" placeholder="Content" required />
      <button type="submit">Create Post</button>
    </form>
  )
}
```

### Server Actions with useActionState (React 19)

```typescript
"use client"

import { useActionState } from "react"
import { createPost } from "@/app/actions"

export function PostForm() {
  const [state, formAction, isPending] = useActionState(createPost, {
    message: "",
  })
  
  return (
    <form action={formAction}>
      <input name="title" required />
      <textarea name="content" required />
      <button disabled={isPending}>
        {isPending ? "Creating..." : "Create Post"}
      </button>
      {state.message && <p>{state.message}</p>}
    </form>
  )
}
```

## API Routes

### Basic Route Handler

```typescript
// app/api/users/route.ts
import { NextRequest, NextResponse } from "next/server"

export async function GET() {
  const users = await prisma.user.findMany()
  return NextResponse.json(users)
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  const user = await prisma.user.create({ data: body })
  return NextResponse.json(user, { status: 201 })
}
```

### Dynamic API Routes

```typescript
// app/api/users/[id]/route.ts
interface RouteParams {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { id } = await params
  const user = await prisma.user.findUnique({ where: { id } })
  
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }
  
  return NextResponse.json(user)
}
```

## Layouts and Templates

### Root Layout

```typescript
// app/layout.tsx
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "My App",
  description: "A Next.js 16 application",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <nav>Navigation</nav>
        <main>{children}</main>
        <footer>Footer</footer>
      </body>
    </html>
  )
}
```

### Nested Layouts

```typescript
// app/dashboard/layout.tsx
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex">
      <aside className="w-64">Sidebar</aside>
      <div className="flex-1">{children}</div>
    </div>
  )
}
```

## Metadata API

### Static Metadata

```typescript
// app/page.tsx
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Home Page",
  description: "Welcome to my site",
  keywords: ["nextjs", "react", "web"],
  openGraph: {
    title: "Home Page",
    description: "Welcome",
    images: ["/og-image.jpg"],
  },
}
```

### Dynamic Metadata

```typescript
// app/blog/[slug]/page.tsx
import type { Metadata } from "next"

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)
  
  return {
    title: post.title,
    description: post.excerpt,
  }
}
```

## Loading and Error States

### Loading UI

```typescript
// app/blog/loading.tsx
export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="h-8 bg-gray-200 animate-pulse rounded" />
      <div className="h-4 bg-gray-200 animate-pulse rounded w-3/4" />
      <div className="h-4 bg-gray-200 animate-pulse rounded w-1/2" />
    </div>
  )
}
```

### Error Boundary

```typescript
"use client"

// app/blog/error.tsx
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="text-center py-12">
      <h2 className="text-2xl font-bold text-red-600">Something went wrong!</h2>
      <p className="mt-2 text-gray-600">{error.message}</p>
      <button
        onClick={reset}
        className="mt-4 px-4 py-2 bg-blue-600 text-white rounded"
      >
        Try again
      </button>
    </div>
  )
}
```

## Middleware

```typescript
// middleware.ts
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function middleware(request: NextRequest) {
  // Check for auth token
  const token = request.cookies.get("token")
  
  if (!token && request.nextUrl.pathname.startsWith("/dashboard")) {
    return NextResponse.redirect(new URL("/login", request.url))
  }
  
  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/protected/:path*"],
}
```

## Image Optimization

```typescript
import Image from "next/image"

export function Avatar({ src, alt }: { src: string; alt: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      width={64}
      height={64}
      className="rounded-full"
      priority // Load immediately for LCP images
    />
  )
}
```

## Link and Navigation

```typescript
import Link from "next/link"

export function Navigation() {
  return (
    <nav>
      <Link href="/">Home</Link>
      <Link href="/about">About</Link>
      <Link href="/blog/hello-world">Blog Post</Link>
    </nav>
  )
}
```

### Programmatic Navigation

```typescript
"use client"

import { useRouter } from "next/navigation"

export function BackButton() {
  const router = useRouter()
  
  return (
    <button onClick={() => router.back()}>
      Go Back
    </button>
  )
}
```

## Route Groups

Organize routes without affecting URL structure:

```
app/
├── (marketing)/          # Route group - no URL segment
│   ├── page.tsx         # /
│   ├── about/
│   │   └── page.tsx     # /about
│   └── contact/
│       └── page.tsx     # /contact
├── (shop)/
│   ├── layout.tsx       # Shop-specific layout
│   ├── products/
│   │   └── page.tsx     # /products
│   └── cart/
│       └── page.tsx     # /cart
└── dashboard/           # No group - different layout
    └── page.tsx
```

## Parallel Routes

Render multiple pages in the same layout:

```
app/
└── @team/              # Parallel route slot
    ├── page.tsx
    └── settings/
        └── page.tsx
```

```typescript
// app/layout.tsx
export default function Layout({
  children,
  team,
}: {
  children: React.ReactNode
  team: React.ReactNode
}) {
  return (
    <div className="flex">
      <div className="w-1/2">{children}</div>
      <div className="w-1/2">{team}</div>
    </div>
  )
}
```

## Intercepting Routes

Show modal instead of navigating:

```
app/
├── feed/
│   └── page.tsx        # Full page
└── feed/
    └── @modal/
        └── (.)photo/   # Intercept /photo when coming from /feed
            └── page.tsx # Shows as modal
```

## Configuration

### next.config.ts

```typescript
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Enable React Compiler (React 19)
  experimental: {
    reactCompiler: true,
  },
  
  // Image domains
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.example.com",
      },
    ],
  },
  
  // Redirects
  async redirects() {
    return [
      {
        source: "/old-path",
        destination: "/new-path",
        permanent: true,
      },
    ]
  },
  
  // Rewrites
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "https://api.example.com/:path*",
      },
    ]
  },
}

export default nextConfig
```

## Deployment

### Build Commands

```bash
# Development
npm run dev

# Production build
npm run build

# Start production server
npm start
```

### Environment Variables

```bash
# .env.local (never commit)
DATABASE_URL="postgresql://..."
NEXTAUTH_SECRET="your-secret"

# .env (committed, public)
NEXT_PUBLIC_API_URL="https://api.example.com"
```

- `NEXT_PUBLIC_*` - Accessible in browser
- Without prefix - Server-only

## Best Practices

### 1. Prefer Server Components

```typescript
// ✅ Good - Server Component
export default async function Page() {
  const data = await fetchData()
  return <div>{data}</div>
}

// ❌ Avoid - Client Component for data fetching
"use client"
export default function Page() {
  const [data, setData] = useState()
  useEffect(() => { fetchData().then(setData) }, [])
  return <div>{data}</div>
}
```

### 2. Use Server Actions for Mutations

```typescript
// ✅ Good - Server Action
"use server"
export async function deleteItem(id: string) {
  await prisma.item.delete({ where: { id } })
  revalidatePath("/items")
}

// ❌ Avoid - API route for simple mutations
// app/api/items/[id]/route.ts
export async function DELETE() { ... }
```

### 3. Handle Loading and Error States

Always create `loading.tsx` and `error.tsx` files for better UX.

### 4. Optimize Images

Always use `next/image` for automatic optimization.

### 5. Use TypeScript Strict Mode

```json
// tsconfig.json
{
  "compilerOptions": {
    "strict": true
  }
}
```

## Resources

- Official Docs: https://nextjs.org/docs
- App Router: https://nextjs.org/docs/app
- API Reference: https://nextjs.org/docs/api-reference
- Examples: https://github.com/vercel/next.js/tree/canary/examples
