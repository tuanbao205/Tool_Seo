export interface AuthenticatedUser {
  readonly id: string;
  readonly workspaceId: string;
  readonly fullName: string;
  readonly role: "owner" | "strategist" | "writer" | "reviewer" | "publisher";
}

export const DEMO_USER: AuthenticatedUser = {
  id: "c1a3f3c7-67cf-43c0-a8e5-4f15969516ff",
  workspaceId: "822e4112-3bb9-46ea-b767-f606387ae652",
  fullName: "Nguyễn Minh Anh",
  role: "owner",
};

