---
name: authjs-v5
description: Use when:
---



# Auth.js v5 (NextAuth.js) Expert

## When to Use This Skill

Use when:
- Setting up authentication in Next.js 16
- Configuring OAuth providers (Google, GitHub, Discord)
- Implementing credentials-based auth
- Protecting routes with middleware
- Managing sessions and JWTs
- Working with database adapters
- Setting up role-based access control

## What's New in Auth.js v5

Auth.js v5 (formerly NextAuth.js v5) is a complete rewrite with:
- **Framework-agnostic core** - Works with Next.js, SvelteKit, Express, etc.
- **Edge runtime support** - Full compatibility with Vercel Edge
- **Simplified configuration** - Cleaner API
- **Improved TypeScript** - Better type inference
- **React 19 compatibility** - Works with Server Components

## Installation & Setup

### 1. Install Dependencies

```bash
npm install next-auth@beta

# For database adapter (Prisma)
npm install @auth/prisma-adapter

# Required peer dependencies (usually already installed)
npm install react react-dom
```

### 2. Environment Variables

```env
# .env.local
AUTH_SECRET="your-secret-key-min-32-chars"  # Generate with: openssl rand -base64 32

# OAuth Providers
AUTH_GOOGLE_ID="your-google-client-id"
AUTH_GOOGLE_SECRET="your-google-client-secret"

AUTH_GITHUB_ID="your-github-client-id"
AUTH_GITHUB_SECRET="your-github-client-secret"

AUTH_DISCORD_ID="your-discord-client-id"
AUTH_DISCORD_SECRET="your-discord-client-secret"

# Database (for session storage)
DATABASE_URL="postgresql://user:pass@localhost:5432/db"
```

### 3. Create Auth Configuration

```typescript
// lib/auth.ts
import { NextAuthOptions } from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"
import Discord from "next-auth/providers/discord"
import Credentials from "next-auth/providers/credentials"
import { prisma } from "./prisma"
import bcrypt from "bcryptjs"

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  
  // Configure authentication providers
  providers: [
    // OAuth Providers
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
    
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
    }),
    
    Discord({
      clientId: process.env.AUTH_DISCORD_ID!,
      clientSecret: process.env.AUTH_DISCORD_SECRET!,
    }),
    
    // Credentials Provider (email/password)
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }
        
        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        })
        
        if (!user || !user.password) {
          return null
        }
        
        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        )
        
        if (!isPasswordValid) {
          return null
        }
        
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
        }
      },
    }),
  ],
  
  // Session configuration
  session: {
    strategy: "database", // Use "jwt" for JWT sessions
    maxAge: 30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60, // 24 hours
  },
  
  // Callbacks for customizing behavior
  callbacks: {
    async session({ session, user }) {
      // Add custom data to session
      if (session.user) {
        session.user.id = user.id
        session.user.role = user.role
      }
      return session
    },
    
    async signIn({ user, account, profile }) {
      // Custom sign-in logic
      // Return true to allow, false to deny
      return true
    },
  },
  
  // Custom pages
  pages: {
    signIn: "/prihlasenie",
    error: "/auth/error",
    verifyRequest: "/auth/verify",
  },
  
  // Events
  events: {
    async signIn({ user, isNewUser }) {
      console.log(`User ${user.email} signed in`)
      if (isNewUser) {
        console.log("New user created")
      }
    },
  },
  
  // Debug mode (development only)
  debug: process.env.NODE_ENV === "development",
}
```

### 4. Create API Route

```typescript
// app/api/auth/[...nextauth]/route.ts
import NextAuth from "next-auth"
import { authOptions } from "@/lib/auth"

const handler = NextAuth(authOptions)

export { handler as GET, handler as POST }
```

### 5. Prisma Schema for Auth

```prisma
// prisma/schema.prisma
model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
}

model Session {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model User {
  id            String    @id @default(cuid())
  name          String?
  email         String?   @unique
  emailVerified DateTime?
  image         String?
  password      String?   // For credentials provider
  role          Role      @default(USER)
  
  accounts      Account[]
  sessions      Session[]
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime

  @@unique([identifier, token])
}

enum Role {
  USER
  INSTRUCTOR
  ADMIN
}
```

## Session Management

### Server-Side (App Router)

```typescript
// Server Component
import { auth } from "@/lib/auth"

export default async function DashboardPage() {
  const session = await auth()
  
  if (!session) {
    redirect("/prihlasenie")
  }
  
  return (
    <div>
      <h1>Welcome, {session.user.name}</h1>
      <p>Role: {session.user.role}</p>
    </div>
  )
}
```

### Client-Side

```typescript
"use client"

import { useSession, signIn, signOut } from "next-auth/react"

export function AuthButton() {
  const { data: session, status } = useSession()
  
  if (status === "loading") {
    return <button disabled>Loading...</button>
  }
  
  if (session) {
    return (
      <button onClick={() => signOut()}>
        Sign out {session.user.email}
      </button>
    )
  }
  
  return (
    <button onClick={() => signIn()}>
      Sign in
    </button>
  )
}
```

### Session Provider

```typescript
// app/providers.tsx
"use client"

import { SessionProvider } from "next-auth/react"

export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>
}
```

```typescript
// app/layout.tsx
import { Providers } from "./providers"

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
```

## Middleware (Route Protection)

```typescript
// middleware.ts
import { withAuth } from "next-auth/middleware"
import { NextResponse } from "next/server"

export default withAuth(
  function middleware(req) {
    // Check user role for protected routes
    if (
      req.nextUrl.pathname.startsWith("/admin") &&
      req.nextauth.token?.role !== "ADMIN"
    ) {
      return NextResponse.redirect(new URL("/unauthorized", req.url))
    }
    
    // Instructor routes
    if (
      req.nextUrl.pathname.startsWith("/instructor") &&
      !["ADMIN", "INSTRUCTOR"].includes(req.nextauth.token?.role)
    ) {
      return NextResponse.redirect(new URL("/unauthorized", req.url))
    }
    
    return NextResponse.next()
  },
  {
    callbacks: {
      authorized({ req, token }) {
        // Allow access to public routes
        if (req.nextUrl.pathname === "/") return true
        
        // Require auth for all other routes
        return token !== null
      },
    },
  }
)

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/instructor/:path*",
  ],
}
```

## Login Page

```typescript
// app/prihlasenie/page.tsx
"use client"

import { signIn } from "next-auth/react"
import { useState } from "react"
import { useSearchParams } from "next/navigation"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard"
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
      callbackUrl,
    })
    
    if (result?.error) {
      setError("Invalid email or password")
    } else {
      window.location.href = callbackUrl
    }
  }
  
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-full max-w-md p-8 bg-white rounded-lg shadow">
        <h1 className="text-2xl font-bold mb-6">Sign In</h1>
        
        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded">
            {error}
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border rounded"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border rounded"
              required
            />
          </div>
          
          <button
            type="submit"
            className="w-full py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Sign In
          </button>
        </form>
        
        <div className="mt-6">
          <p className="text-center text-sm text-gray-600 mb-4">Or continue with</p>
          <div className="space-y-2">
            <button
              onClick={() => signIn("google", { callbackUrl })}
              className="w-full py-2 border rounded hover:bg-gray-50"
            >
              Google
            </button>
            <button
              onClick={() => signIn("github", { callbackUrl })}
              className="w-full py-2 border rounded hover:bg-gray-50"
            >
              GitHub
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
```

## OAuth Provider Setup

### Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project or select existing
3. Go to "APIs & Services" → "Credentials"
4. Click "Create Credentials" → "OAuth client ID"
5. Application type: Web application
6. Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google`
7. Add production URI when deploying
8. Copy Client ID and Secret to `.env.local`

### GitHub OAuth

1. Go to GitHub Settings → Developer settings → OAuth Apps
2. Click "New OAuth App"
3. Application name: Your app name
4. Homepage URL: `http://localhost:3000`
5. Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
6. Register and copy Client ID and Secret

### Discord OAuth

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application
3. Go to "OAuth2" → "General"
4. Add redirect: `http://localhost:3000/api/auth/callback/discord`
5. Copy Client ID and Secret

## Custom Callbacks

### JWT Callback (for JWT sessions)

```typescript
// lib/auth.ts
callbacks: {
  async jwt({ token, user, account }) {
    // Initial sign in
    if (account && user) {
      return {
        ...token,
        accessToken: account.access_token,
        refreshToken: account.refresh_token,
        accessTokenExpires: account.expires_at * 1000,
        user,
      }
    }
    
    // Return previous token if not expired
    if (Date.now() < token.accessTokenExpires) {
      return token
    }
    
    // Access token expired, refresh it
    return refreshAccessToken(token)
  },
  
  async session({ session, token }) {
    session.user = token.user
    session.accessToken = token.accessToken
    session.error = token.error
    return session
  },
}
```

### Sign In Callback

```typescript
callbacks: {
  async signIn({ user, account, profile, email, credentials }) {
    // Only allow specific domains
    if (account?.provider === "google") {
      const allowedDomains = ["example.com", "company.com"]
      const userDomain = user.email?.split("@")[1]
      
      if (!allowedDomains.includes(userDomain)) {
        return false
      }
    }
    
    // Check if user is blocked
    const existingUser = await prisma.user.findUnique({
      where: { email: user.email },
    })
    
    if (existingUser?.status === "BLOCKED") {
      return false
    }
    
    return true
  },
}
```

## TypeScript Types

```typescript
// types/next-auth.d.ts
import { DefaultSession, DefaultUser } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      role: "USER" | "INSTRUCTOR" | "ADMIN"
    } & DefaultSession["user"]
  }
  
  interface User extends DefaultUser {
    role?: "USER" | "INSTRUCTOR" | "ADMIN"
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "USER" | "INSTRUCTOR" | "ADMIN"
    accessToken?: string
    refreshToken?: string
    accessTokenExpires?: number
    error?: string
  }
}
```

## Role-Based Access Control

### Check Role in Components

```typescript
// Server Component
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"

export default async function AdminPage() {
  const session = await auth()
  
  if (session?.user?.role !== "ADMIN") {
    redirect("/unauthorized")
  }
  
  return <div>Admin Dashboard</div>
}
```

```typescript
// Client Component
"use client"

import { useSession } from "next-auth/react"

export function AdminButton() {
  const { data: session } = useSession()
  
  if (session?.user?.role !== "ADMIN") {
    return null
  }
  
  return <button>Admin Action</button>
}
```

## Error Handling

### Custom Error Page

```typescript
// app/auth/error/page.tsx
"use client"

import { useSearchParams } from "next/navigation"

const errors = {
  Configuration: "There is a problem with the server configuration.",
  AccessDenied: "You do not have permission to sign in.",
  Verification: "The verification token has expired or is invalid.",
  OAuthSignin: "Error in OAuth sign in.",
  OAuthCallback: "Error in OAuth callback.",
  OAuthCreateAccount: "Could not create OAuth provider account.",
  EmailCreateAccount: "Could not create email provider account.",
  Callback: "Error in the OAuth callback handler.",
  OAuthAccountNotLinked: "Email already used with different provider.",
  EmailSignin: "Check your email address.",
  CredentialsSignin: "Sign in failed. Check your credentials.",
  SessionRequired: "Please sign in to access this page.",
  Default: "Unable to sign in.",
}

export default function AuthErrorPage() {
  const searchParams = useSearchParams()
  const error = searchParams.get("error")
  
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="max-w-md p-8 bg-white rounded-lg shadow text-center">
        <h1 className="text-2xl font-bold text-red-600 mb-4">Authentication Error</h1>
        <p className="text-gray-600">
          {errors[error as keyof typeof errors] || errors.Default}
        </p>
        <a
          href="/prihlasenie"
          className="mt-6 inline-block px-6 py-2 bg-blue-600 text-white rounded"
        >
          Back to Sign In
        </a>
      </div>
    </div>
  )
}
```

## Best Practices

### 1. Always Use HTTPS in Production

```env
# .env.local
NEXTAUTH_URL="https://yourdomain.com"
AUTH_SECRET="your-secure-secret-min-32-chars"
```

### 2. Generate Secure Secrets

```bash
# Generate a secure secret
openssl rand -base64 32
```

### 3. Use Database Sessions for Scale

```typescript
// lib/auth.ts
session: {
  strategy: "database", // Better for multiple servers
}
```

### 4. Implement Proper Logout

```typescript
"use client"

import { signOut } from "next-auth/react"

export function LogoutButton() {
  return (
    <button
      onClick={() => signOut({ callbackUrl: "/" })}
    >
      Sign Out
    </button>
  )
}
```

### 5. Handle OAuth Account Linking

```typescript
callbacks: {
  async signIn({ user, account, profile }) {
    if (account?.provider === "google") {
      const existingUser = await prisma.user.findUnique({
        where: { email: user.email },
      })
      
      if (existingUser) {
        // Link accounts if needed
        await prisma.account.upsert({
          where: {
            provider_providerAccountId: {
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
          },
          update: {},
          create: {
            userId: existingUser.id,
            type: account.type,
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            access_token: account.access_token,
            refresh_token: account.refresh_token,
            expires_at: account.expires_at,
          },
        })
      }
    }
    return true
  },
}
```

### 6. Protect Against CSRF

Auth.js v5 automatically handles CSRF protection. Don't disable it:

```typescript
// ❌ Don't do this
csrf: false

// ✅ Keep default (enabled)
// csrf property not needed
```

### 7. Use Environment Variables for Secrets

```typescript
// ❌ Bad - hardcoded secrets
secret: "my-secret-key"

// ✅ Good - use environment
secret: process.env.AUTH_SECRET
```

## Resources

- Auth.js Documentation: https://authjs.dev
- NextAuth.js v5 Guide: https://authjs.dev/guides/upgrade-to-v5
- OAuth Providers: https://authjs.dev/reference/core/providers
- Database Adapters: https://authjs.dev/reference/core/adapters
- Deployment Guide: https://authjs.dev/guides/deployment
