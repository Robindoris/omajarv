---
name: tailwind-v4
description: Use when:
---



# Tailwind CSS v4 Expert

## When to Use This Skill

Use when:
- Working with Tailwind CSS version 4 features
- Configuring Tailwind v4 projects
- Migrating from Tailwind v3 to v4
- Understanding the CSS-first configuration approach
- Using the @theme directive and @import-based setup

## Key Differences from Tailwind v3

### CSS-First Configuration (No tailwind.config.js)

Tailwind v4 moves configuration to CSS files using the `@theme` directive:

```css
/* app/globals.css or styles.css */
@import "tailwindcss";

@theme {
  /* Colors */
  --color-primary: #3b82f6;
  --color-secondary: #8b5cf6;
  
  /* Fonts */
  --font-sans: "Inter", system-ui, sans-serif;
  --font-mono: "Fira Code", monospace;
  
  /* Spacing */
  --spacing-18: 4.5rem;
  --spacing-88: 22rem;
  
  /* Animations */
  --animate-fade-in: fade-in 0.5s ease-out;
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
```

### No PostCSS Configuration Needed

Tailwind v4 uses Lightning CSS for faster compilation:
- No `postcss.config.js` required
- Built-in CSS nesting support
- Automatic vendor prefixing

### Import Tailwind Directly

```css
/* Instead of v3's @tailwind directives: */
/* @tailwind base; */
/* @tailwind components; */
/* @tailwind utilities; */

/* v4 uses a single import: */
@import "tailwindcss";
```

## Common Patterns

### Custom Colors

```css
@theme {
  --color-brand: #0ea5e9;
  --color-brand-light: #38bdf8;
  --color-brand-dark: #0284c7;
}
```

Usage: `text-brand`, `bg-brand-light`, `border-brand-dark`

### Custom Fonts

```css
@theme {
  --font-heading: "Poppins", sans-serif;
  --font-body: "Inter", sans-serif;
}
```

Usage: `font-heading`, `font-body`

### Dark Mode (Automatic)

```css
/* Automatic dark mode with class strategy */
@import "tailwindcss";

@theme {
  --color-surface: #ffffff;
  --color-surface-dark: #0f172a;
}
```

Use with `dark:` prefix: `bg-surface dark:bg-surface-dark`

### Responsive Breakpoints

Default breakpoints (unchanged from v3):
- `sm:` - 640px
- `md:` - 768px
- `lg:` - 1024px
- `xl:` - 1280px
- `2xl:` - 1536px

```html
<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
  <!-- Responsive grid -->
</div>
```

## Utility Classes Cheatsheet

### Layout
- Flexbox: `flex`, `items-center`, `justify-between`, `gap-4`
- Grid: `grid`, `grid-cols-3`, `col-span-2`, `gap-6`
- Position: `relative`, `absolute`, `fixed`, `sticky`, `top-0`, `z-50`

### Spacing
- Padding: `p-4`, `px-6`, `py-2`, `pt-8`
- Margin: `m-4`, `mx-auto`, `mb-4`, `mt-8`

### Sizing
- Width: `w-full`, `w-64`, `w-1/2`, `min-w-0`, `max-w-md`
- Height: `h-screen`, `h-64`, `min-h-full`

### Typography
- Size: `text-sm`, `text-lg`, `text-2xl`
- Weight: `font-normal`, `font-bold`, `font-semibold`
- Color: `text-gray-600`, `text-slate-900`, `text-white`
- Alignment: `text-center`, `text-right`, `text-justify`

### Backgrounds & Borders
- Background: `bg-white`, `bg-slate-900`, `bg-gradient-to-r`
- Border: `border`, `border-2`, `border-gray-300`, `rounded-lg`

### Effects
- Shadow: `shadow-md`, `shadow-lg`, `shadow-xl`
- Opacity: `opacity-50`, `opacity-75`
- Blur: `blur-sm`, `backdrop-blur-md`

### Transitions & Animations
- Transition: `transition-all`, `duration-300`, `ease-in-out`
- Transform: `hover:scale-105`, `hover:-translate-y-1`

## Best Practices

### 1. Use Arbitrary Values Sparingly

```html
<!-- Good: Use scale utilities -->
<div class="w-64 h-32"></div>

<!-- Avoid: Arbitrary values when scale exists -->
<div class="w-[250px] h-[123px]"></div>
```

### 2. Component Extraction

Create reusable components instead of repeating long class strings:

```tsx
// components/ui/Button.tsx
export function Button({ children, variant = "primary" }) {
  const base = "px-4 py-2 rounded-lg font-medium transition-colors";
  const variants = {
    primary: "bg-blue-600 text-white hover:bg-blue-700",
    secondary: "bg-gray-200 text-gray-800 hover:bg-gray-300",
    danger: "bg-red-600 text-white hover:bg-red-700"
  };
  
  return <button className={cn(base, variants[variant])}>{children}</button>;
}
```

### 3. Use cn() Utility for Conditional Classes

```tsx
import { cn } from "@/lib/utils";

function Card({ className, children }) {
  return (
    <div className={cn(
      "rounded-xl border bg-card p-6 shadow-sm",
      className
    )}>
      {children}
    </div>
  );
}
```

### 4. Leverage CSS Variables in @theme

```css
@theme {
  --color-primary-50: #eff6ff;
  --color-primary-100: #dbeafe;
  --color-primary-500: #3b82f6;
  --color-primary-600: #2563eb;
  --color-primary-900: #1e3a8a;
}
```

## Migration from v3 to v4

### Step 1: Update Dependencies

```bash
npm uninstall tailwindcss postcss autoprefixer
npm install tailwindcss@4
```

### Step 2: Convert Configuration

Move from `tailwind.config.js` to CSS `@theme`:

```javascript
// OLD: tailwind.config.js
module.exports = {
  theme: {
    extend: {
      colors: {
        brand: '#0ea5e9',
      },
    },
  },
}
```

```css
/* NEW: globals.css */
@import "tailwindcss";

@theme {
  --color-brand: #0ea5e9;
}
```

### Step 3: Remove PostCSS Config

Delete `postcss.config.js` - no longer needed.

## Troubleshooting

### Classes Not Applying

1. Check import: Ensure `@import "tailwindcss"` is in your CSS
2. Check file path: Make sure CSS file is imported in your app
3. Check for typos: Tailwind classes must be exact

### Custom Theme Not Working

```css
/* Correct */
@theme {
  --color-custom: #123456;
}

/* Incorrect - missing dashes */
@theme {
  color-custom: #123456;
}
```

### Build Performance

Tailwind v4 is significantly faster, but:
- Use `@source` directive to specify content paths if needed
- Avoid overly broad glob patterns
- Consider using `@layer` for custom utilities

## Resources

- Official Docs: https://tailwindcss.com/docs
- v4 Migration Guide: https://tailwindcss.com/docs/v4-beta
- Color Palette: https://tailwindcss.com/docs/customizing-colors
- Playground: https://play.tailwindcss.com
