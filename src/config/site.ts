export const siteConfig = {
  name: "Meridian",
  description:
    "Project and operations management for professional teams, consultancies and agencies.",
} as const;

export const routes = {
  home: "/",
  privacyPolicy: "/privacy-policy",
  terms: "/terms",
  signIn: "/sign-in",
  signUp: "/sign-up",
  onboarding: "/onboarding",
  invite: (token: string) => `/invite/${token}`,
  workspace: (slug: string) => `/w/${slug}`,
  workspaceInbox: (slug: string) => `/w/${slug}/inbox`,
  workspaceTasks: (slug: string) => `/w/${slug}/tasks`,
  workspaceProjects: (slug: string) => `/w/${slug}/projects`,
  workspaceProject: (slug: string, projectId: string) => `/w/${slug}/projects/${projectId}`,
  workspaceClients: (slug: string) => `/w/${slug}/clients`,
  workspaceClient: (slug: string, clientId: string) => `/w/${slug}/clients/${clientId}`,
  workspaceTime: (slug: string) => `/w/${slug}/time`,
  workspaceBudgets: (slug: string) => `/w/${slug}/budgets`,
  workspaceDocuments: (slug: string) => `/w/${slug}/documents`,
  workspaceDocument: (slug: string, documentId: string) => `/w/${slug}/documents/${documentId}`,
  workspaceApprovals: (slug: string) => `/w/${slug}/approvals`,
  workspaceReports: (slug: string) => `/w/${slug}/reports`,
  workspaceAutomations: (slug: string) => `/w/${slug}/automations`,
  workspacePortal: (slug: string) => `/w/${slug}/portal`,
  workspaceTeam: (slug: string) => `/w/${slug}/team`,
  workspaceActivity: (slug: string) => `/w/${slug}/activity`,
  workspaceSettings: (slug: string) => `/w/${slug}/settings`,
  workspaceProfile: (slug: string) => `/w/${slug}/settings/profile`,
} as const;
