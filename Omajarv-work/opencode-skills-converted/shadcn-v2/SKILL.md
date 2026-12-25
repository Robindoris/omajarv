---
name: shadcn-v2
description: Use when:
---



# shadcn/ui v2 Expert

## When to Use This Skill

Use when:
- Installing shadcn/ui components
- Customizing shadcn/ui themes
- Working with Radix UI primitives
- Implementing accessible UI components
- Setting up forms with react-hook-form and zod
- Creating consistent design systems

## What is shadcn/ui?

shadcn/ui is a collection of reusable components built on:
- **Radix UI** - Headless, accessible UI primitives
- **Tailwind CSS** - Utility-first styling
- **React** - Component-based architecture
- **TypeScript** - Type-safe development

Unlike traditional component libraries, shadcn/ui components are **copy-paste** - you own the code and can customize everything.

## Installation (v2 with Tailwind v4)

### 1. Initialize shadcn/ui

```bash
npx shadcn@latest init --yes --template next --base-color slate
```

### 2. Install Components

```bash
# Install individual components
npx shadcn@latest add button
npx shadcn@latest add card
npx shadcn@latest add input
npx shadcn@latest add dialog
npx shadcn@latest add dropdown-menu

# Or multiple at once
npx shadcn@latest add button card input dialog dropdown-menu
```

### 3. Install Dependencies

```bash
# For forms
npm install react-hook-form zod @hookform/resolvers

# For animations
npm install framer-motion

# For icons
npm install lucide-react
```

## Component Categories

### 1. Layout Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Card | Container with header, content, footer | `npx shadcn add card` |
| Sheet | Slide-out panel/drawer | `npx shadcn add sheet` |
| Separator | Visual divider | `npx shadcn add separator` |
| ScrollArea | Custom scrollbar | `npx shadcn add scroll-area` |

**Example Usage:**
```tsx
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";

<Card>
  <CardHeader>
    <CardTitle>Course Title</CardTitle>
    <CardDescription>Course description goes here</CardDescription>
  </CardHeader>
  <CardContent>
    <p>Lesson content...</p>
  </CardContent>
  <CardFooter>
    <Button>Continue</Button>
  </CardFooter>
</Card>
```

### 2. Form Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Button | Clickable action element | `npx shadcn add button` |
| Input | Text input field | `npx shadcn add input` |
| Label | Form field label | `npx shadcn add label` |
| Textarea | Multi-line text input | `npx shadcn add textarea` |
| Checkbox | Toggle option | `npx shadcn add checkbox` |
| RadioGroup | Single selection | `npx shadcn add radio-group` |
| Select | Dropdown selection | `npx shadcn add select` |
| Switch | Toggle switch | `npx shadcn add switch` |
| Slider | Range slider | `npx shadcn add slider` |
| Calendar | Date picker | `npx shadcn add calendar` |

**Form Example with react-hook-form:**
```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const formSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(8, "Password must be 8+ characters"),
});

export function LoginForm() {
  const form = useForm({
    resolver: zodResolver(formSchema),
  });

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" {...form.register("email")} />
        {form.formState.errors.email && (
          <p className="text-sm text-red-500">{form.formState.errors.email.message}</p>
        )}
      </div>
      <Button type="submit">Login</Button>
    </form>
  );
}
```

### 3. Navigation Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Tabs | Tabbed interface | `npx shadcn add tabs` |
| Breadcrumb | Navigation path | `npx shadcn add breadcrumb` |
| Command | Command palette | `npx shadcn add command` |
| Menubar | Top menu bar | `npx shadcn add menubar` |
| NavigationMenu | Dropdown navigation | `npx shadcn add navigation-menu` |

**Tabs Example:**
```tsx
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

<Tabs defaultValue="lessons" className="w-full">
  <TabsList>
    <TabsTrigger value="lessons">Lessons</TabsTrigger>
    <TabsTrigger value="progress">Progress</TabsTrigger>
    <TabsTrigger value="settings">Settings</TabsTrigger>
  </TabsList>
  <TabsContent value="lessons">Lesson content...</TabsContent>
  <TabsContent value="progress">Progress charts...</TabsContent>
  <TabsContent value="settings">Settings form...</TabsContent>
</Tabs>
```

### 4. Overlay Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Dialog | Modal dialog | `npx shadcn add dialog` |
| AlertDialog | Confirmation dialog | `npx shadcn add alert-dialog` |
| Popover | Floating content | `npx shadcn add popover` |
| Tooltip | Hover tooltip | `npx shadcn add tooltip` |
| HoverCard | Preview on hover | `npx shadcn add hover-card` |
| Drawer | Mobile-friendly sheet | `npx shadcn add drawer` |

**Dialog Example:**
```tsx
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

<Dialog>
  <DialogTrigger asChild>
    <Button variant="outline">Open Dialog</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Confirm Action</DialogTitle>
      <DialogDescription>
        Are you sure you want to proceed?
      </DialogDescription>
    </DialogHeader>
    <div className="flex justify-end gap-2">
      <Button variant="outline">Cancel</Button>
      <Button>Confirm</Button>
    </div>
  </DialogContent>
</Dialog>
```

### 5. Feedback Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Alert | Status message | `npx shadcn add alert` |
| Toast | Notification popup | `npx shadcn add sonner` |
| Progress | Progress bar | `npx shadcn add progress` |
| Skeleton | Loading placeholder | `npx shadcn add skeleton` |
| Badge | Status label | `npx shadcn add badge` |
| Avatar | User image | `npx shadcn add avatar` |

**Alert Example:**
```tsx
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info } from "lucide-react";

<Alert>
  <Info className="h-4 w-4" />
  <AlertTitle>Heads up!</AlertTitle>
  <AlertDescription>
    You can add components to your app using the CLI.
  </AlertDescription>
</Alert>
```

### 6. Data Display Components

| Component | Purpose | Install Command |
|-----------|---------|-----------------|
| Table | Data table | `npx shadcn add table` |
| Accordion | Expandable sections | `npx shadcn add accordion` |
| Collapsible | Toggle content | `npx shadcn add collapsible` |
| Resizable | Split pane | `npx shadcn add resizable` |
| AspectRatio | Maintain ratio | `npx shadcn add aspect-ratio` |

## Theming with Tailwind v4

### Theme Configuration

Components use CSS variables defined in `app/globals.css`:

```css
@theme {
  /* Base colors */
  --color-background: hsl(0 0% 100%);
  --color-foreground: hsl(222.2 84% 4.9%);
  
  /* Card */
  --color-card: hsl(0 0% 100%);
  --color-card-foreground: hsl(222.2 84% 4.9%);
  
  /* Primary accent */
  --color-primary: hsl(222.2 47.4% 11.2%);
  --color-primary-foreground: hsl(210 40% 98%);
  
  /* Secondary */
  --color-secondary: hsl(210 40% 96.1%);
  --color-secondary-foreground: hsl(222.2 47.4% 11.2%);
  
  /* Muted */
  --color-muted: hsl(210 40% 96.1%);
  --color-muted-foreground: hsl(215.4 16.3% 46.9%);
  
  /* Border */
  --color-border: hsl(214.3 31.8% 91.4%);
  --color-input: hsl(214.3 31.8% 91.4%);
  
  /* Ring */
  --color-ring: hsl(222.2 84% 4.9%);
  
  /* Radius */
  --radius-lg: 0.5rem;
  --radius-md: calc(var(--radius-lg) - 2px);
  --radius-sm: calc(var(--radius-md) - 2px);
}

/* Dark theme */
.dark {
  --color-background: hsl(222.2 84% 4.9%);
  --color-foreground: hsl(210 40% 98%);
  /* ... other dark colors ... */
}
```

### Customizing Components

All components are in `src/components/ui/` - edit them directly:

```tsx
// components/ui/button.tsx
// Edit variants, sizes, colors as needed
const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-red-600 text-white hover:bg-red-700",
        outline: "border border-input bg-background hover:bg-accent",
        // Add your own variants
        gradient: "bg-gradient-to-r from-blue-500 to-purple-600 text-white",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
  }
);
```

## Accessibility

All components follow WAI-ARIA guidelines:

- **Keyboard Navigation**: Tab, Enter, Space, Escape, Arrow keys
- **Screen Readers**: Proper ARIA labels and roles
- **Focus Management**: Visible focus indicators
- **Color Contrast**: WCAG AA compliant by default

## Best Practices

### 1. Use Composition Pattern

```tsx
// ✅ Good - Composable components
<Card>
  <CardHeader>
    <CardTitle>Title</CardTitle>
  </CardHeader>
  <CardContent>Content</CardContent>
</Card>

// ❌ Avoid - Monolithic components
<MagicCard title="Title" content="Content" />
```

### 2. Extend, Don't Override

```tsx
// components/ui/custom-button.tsx
import { Button } from "@/components/ui/button";

export function GradientButton({ children, ...props }) {
  return (
    <Button 
      className="bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
      {...props}
    >
      {children}
    </Button>
  );
}
```

### 3. Use cn() for Conditional Classes

```tsx
import { cn } from "@/lib/utils";

function MyComponent({ className, variant }) {
  return (
    <div className={cn(
      "base-classes",
      variant === "primary" && "primary-classes",
      variant === "secondary" && "secondary-classes",
      className
    )}>
      Content
    </div>
  );
}
```

### 4. Form Integration

Always pair form components with proper validation:

```tsx
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

<FormField
  control={form.control}
  name="username"
  render={({ field }) => (
    <FormItem>
      <FormLabel>Username</FormLabel>
      <FormControl>
        <Input placeholder="johndoe" {...field} />
      </FormControl>
      <FormMessage />
    </FormItem>
  )}
/>
```

## Common Patterns

### Authentication Form

```tsx
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export function LoginCard() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl">Login</CardTitle>
        <CardDescription>
          Enter your credentials to access your account
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" placeholder="m@example.com" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" />
        </div>
        <Button className="w-full">Sign In</Button>
      </CardContent>
    </Card>
  );
}
```

### Data Table

```tsx
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

<Table>
  <TableCaption>A list of your recent lessons.</TableCaption>
  <TableHeader>
    <TableRow>
      <TableHead>Lesson</TableHead>
      <TableHead>Status</TableHead>
      <TableHead>Date</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Introduction to AI</TableCell>
      <TableCell><Badge>Completed</Badge></TableCell>
      <TableCell>2026-03-01</TableCell>
    </TableRow>
  </TableBody>
</Table>
```

### Loading States

```tsx
import { Skeleton } from "@/components/ui/skeleton";

function LessonCardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-20 w-full" />
      </CardContent>
    </Card>
  );
}
```

## Resources

- Official Docs: https://ui.shadcn.com
- Component Registry: https://ui.shadcn.com/docs/components
- Themes: https://ui.shadcn.com/themes
- Examples: https://ui.shadcn.com/examples
