import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'
import { RippleButton } from '@/components/magicui/ripple-button'

const buttonVariants = cva(
  // Base neutral style per design system (hairline stroke, no blue)
  'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium disabled:pointer-events-none disabled:opacity-50 select-none '
  + 'border border-[color:var(--border)] bg-transparent text-[color:var(--text)] '
  + 'transition-colors duration-200 ease-out hover:bg-white/5 dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 ring-offset-0 ring-[color:var(--text-weak)]',
  {
    variants: {
      variant: {
        default: 'bg-[color:var(--bg-elev)] hover:bg-white/5',
        destructive: 'text-red-400 border-red-700/60 hover:bg-red-950/20',
        outline: 'bg-transparent hover:bg-white/5',
        secondary: 'bg-transparent hover:bg-white/5',
        ghost: 'bg-transparent border-transparent hover:bg-white/5',
        link: 'bg-transparent border-transparent underline-offset-4 hover:underline',

        // Design Guide Glass Variants
        glass:
          'glass-button text-foreground hover:text-gray-900 transition-all duration-200 border-0',
        'glass-accent':
          'glass-accent text-gray-700 hover:text-gray-900 transition-all duration-200 border-0',
        'glass-primary':
          'bg-gray-200 text-gray-900 hover:bg-gray-300 hover-lift transition-all duration-200 border-0',
        'glass-destructive':
          'bg-destructive/90 backdrop-blur-lg text-destructive-foreground hover:bg-destructive hover-lift transition-all duration-200 border-0',
        'glass-floating':
          'glass-card hover:bg-gray-100 hover-lift text-foreground hover:text-gray-900 transition-all duration-300 border-0'
      },
      size: {
        default: 'h-10 px-4',        // 40px
        sm: 'h-8 rounded-md px-3',   // 32px
        lg: 'h-12 rounded-lg px-6',  // 48px
        icon: 'h-11 w-11 rounded-md', // 44px square with rounded corners

        // Glass-specific sizes with enhanced styling
        'glass-sm': 'h-8 rounded-xl px-3 text-xs',
        'glass-default': 'h-9 rounded-xl px-4 py-2',
        'glass-lg': 'h-12 rounded-2xl px-6 text-base',
        'glass-icon': 'h-9 w-9 rounded-xl',
        'glass-icon-sm': 'h-8 w-8 rounded-lg'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    if (asChild) {
      // Preserve Slot rendering for special cases
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref as any} {...props} />
      )
    }
    // Default: ripple-enhanced button with consistent canvas styling
    const extra = size === 'icon' ? 'btn-icon' : undefined
    return (
      <RippleButton
        className={cn(buttonVariants({ variant, size, className }), extra)}
        rippleColor="rgba(255,255,255,0.18)"
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
