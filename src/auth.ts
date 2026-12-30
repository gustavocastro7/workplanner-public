// Server Components import `auth` from "@/auth". Keep that entry point, but
// delegate to the real Auth.js instance so pages and API routes share the same
// session. A hard-coded fake session here made pages render while every API
// call failed with 401 (the route handlers read the real signed cookie).
export { auth } from "@/lib/auth"
