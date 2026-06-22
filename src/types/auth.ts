import "next-auth"

declare module "next-auth" {
  interface User {
    role?: string
  }
  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: string
    }
  }
}

// Extend JWT type via the main module
declare module "@auth/core/jwt" {
  interface JWT {
    id?: string
    role?: string
  }
}
