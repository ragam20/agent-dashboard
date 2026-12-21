export const paths = {
  onboarding: "/onboarding",
  overview: "/overview",
  sessions: "/sessions",
  detail: "/sessions/:id",
  session: (id: string) => "/sessions/" + encodeURIComponent(id),
  analytics: "/analytics",
  projects: "/projects",
  models: "/models",
  providers: "/providers",
  settings: "/settings",
} as const;
