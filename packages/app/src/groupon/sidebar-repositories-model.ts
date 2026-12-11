// Added for Groupon Desk (fork of Paseo, Apache-2.0): one sidebar section per repository, preserving host-local project and workspace identities; the person's order applies to the whole section, across computers.
/** Groups repository headings without changing daemon projects or moving their workspaces. */
import {
  applyStoredOrdering,
  type SidebarProjectEntry,
  type SidebarWorkspacePlacement,
  type SidebarWorkspacePlacementModel,
} from "@/hooks/sidebar-workspaces-view-model";
import type { HostProjectListItem } from "@/projects/host-project-model";
import { entryOfProject, type RepositoryEntry } from "./repository-picker-model";

interface SidebarRepositoryInput {
  model: SidebarWorkspacePlacementModel;
  projects: readonly HostProjectListItem[];
  repositories: readonly RepositoryEntry[];
}

export function groupSidebarRepositories(
  input: SidebarRepositoryInput,
): SidebarWorkspacePlacementModel {
  const byView = new Map(input.projects.map((project) => [project.viewKey, project]));
  const groups = new Map<string, SidebarProjectEntry[]>();
  for (const project of input.model.projects) {
    const source = byView.get(project.viewKey) ?? null;
    const repository = entryOfProject(input.repositories, source);
    const key = repository?.remote ? `remote:${repository.remote}` : project.viewKey;
    const group = groups.get(key);
    if (group) group.push(project);
    else groups.set(key, [project]);
  }
  const projects = [...groups].map(([key, rows]) => mergeRepositoryGroup(key, rows));
  if (
    projects.length === input.model.projects.length &&
    projects.every((project, index) => project === input.model.projects[index])
  )
    return input.model;
  return {
    projects,
    workspaces: projects.flatMap((project) => project.workspaces),
    projectNamesByViewKey: new Map(
      projects.map((project) => [project.viewKey, project.projectName]),
    ),
  };
}

function mergeRepositoryGroup(key: string, rows: SidebarProjectEntry[]): SidebarProjectEntry {
  const first = rows[0];
  if (!first) throw new Error("A sidebar repository group must have a project");
  if (rows.length === 1 && first.viewKey === key) return first;
  // A live Git checkout supplies the heading and icon ahead of a stale plain-folder record.
  const primary =
    rows.find((row) => row.projectKind === "git" && row.viewKey === key) ??
    rows.find((row) => row.projectKind === "git") ??
    first;
  const ordered = [primary, ...rows.filter((row) => row !== primary)];
  const hosts = new Map<string, SidebarProjectEntry["hosts"][number]>();
  const workspaces = new Map<string, SidebarWorkspacePlacement>();
  for (const row of ordered) {
    for (const host of row.hosts) {
      const hostKey = `${host.serverId}\u0000${host.projectId}`;
      if (!hosts.has(hostKey)) hosts.set(hostKey, host);
    }
  }
  for (const row of rows) {
    for (const workspace of row.workspaces) {
      if (workspaces.has(workspace.workspaceKey)) continue;
      workspaces.set(workspace.workspaceKey, {
        ...workspace,
        projectViewKey: key,
        projectName: primary.projectName,
      });
    }
  }
  return {
    ...primary,
    viewKey: key,
    hosts: [...hosts.values()],
    workspaces: [...workspaces.values()],
  };
}

/**
 * The person's order over the sections as the sidebar shows them. Paseo applies the stored order
 * per daemon project, before the sections join the checkouts of one repository on several
 * computers, so a joined section was each computer's rows one after the other and a drag could
 * only move a row among its own computer's (ENC-15237). The drag stores the section's order under
 * the section's key; this applies it to the whole section, and the project order to the sections.
 * Rows the stored order does not name keep their place. Unchanged sections keep their identity.
 */
export function orderSidebarRepositories(input: {
  model: SidebarWorkspacePlacementModel;
  projectOrder: readonly string[];
  /** Absent while the sidebar sorts by time: only the manual sort has a stored order. */
  workspaceOrderByProject?: Readonly<Record<string, readonly string[]>>;
}): SidebarWorkspacePlacementModel {
  const { model } = input;
  const orderedProjects = applyStoredOrdering({
    items: model.projects,
    storedOrder: [...input.projectOrder],
    getKey: (project) => project.viewKey,
  });
  let changed = orderedProjects.some((project, index) => project !== model.projects[index]);
  // The sections are shared with the unordered model: a reordered one is a copy.
  // eslint-disable-next-line oxc/no-map-spread
  const projects = orderedProjects.map((project) => {
    const storedOrder = input.workspaceOrderByProject?.[project.viewKey];
    if (!storedOrder || storedOrder.length === 0) return project;
    const workspaces = applyStoredOrdering({
      items: project.workspaces,
      storedOrder: [...storedOrder],
      getKey: (workspace) => workspace.workspaceKey,
    });
    if (workspaces.every((workspace, index) => workspace === project.workspaces[index]))
      return project;
    changed = true;
    return { ...project, workspaces };
  });
  if (!changed) return model;
  return {
    projects,
    workspaces: projects.flatMap((project) => project.workspaces),
    projectNamesByViewKey: model.projectNamesByViewKey,
  };
}
