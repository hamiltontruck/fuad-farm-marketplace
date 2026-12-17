declare module "cloudflare:workers" {
  export const env: {
    DB?: import("drizzle-orm/d1").AnyD1Database;
    FUAD_QA_SOURCE_COMMIT?: string;
    FUAD_PUBLIC_WORKER?: string;
    NEXT_PUBLIC_SUPABASE_URL?: string;
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  };
}
