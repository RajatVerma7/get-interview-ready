export const metadata = { title: "Setup required" };

export default function SetupPage() {
  return (
    <div className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-xl font-semibold">Connect Supabase to get started</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The app needs a Supabase project for authentication and storage. Nothing is stored locally.
      </p>
      <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm">
        <li>Create a project at supabase.com (free tier is fine).</li>
        <li>Apply the SQL files in <code className="rounded bg-muted px-1">supabase/migrations</code> in order (SQL editor or <code className="rounded bg-muted px-1">supabase db push</code>).</li>
        <li>
          Copy <code className="rounded bg-muted px-1">.env.example</code> to <code className="rounded bg-muted px-1">.env.local</code> and fill in{" "}
          <code className="rounded bg-muted px-1">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="rounded bg-muted px-1">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
        </li>
        <li>Restart <code className="rounded bg-muted px-1">npm run dev</code>.</li>
      </ol>
      <p className="mt-6 text-xs text-muted-foreground">Full instructions are in README.md.</p>
    </div>
  );
}
