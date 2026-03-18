import { createContext, useContext } from 'react';
import { observer } from 'mobx-react-lite';
import type { RoleProject, GlobalRole } from '../types/domain';
import { isAdmin, isManagerOrAdmin, ProjectRoles } from '../types/domain';

interface ProjectRoleContextValue {
  role: RoleProject | GlobalRole | null;
  isManager: boolean;
  isEditor: boolean;
  isAdmin: boolean;
}

const ProjectRoleContext = createContext<ProjectRoleContextValue>({
  role: null,
  isManager: false,
  isEditor: false,
  isAdmin: false,
});

export const ProjectRoleProvider: React.FC<{
  role: RoleProject | GlobalRole;
  children: React.ReactNode;
}> = observer(({ role, children }) => {
  const value: ProjectRoleContextValue = {
    role,
    isManager: isManagerOrAdmin(role),
    isEditor: role === ProjectRoles.EDITOR,
    isAdmin: isAdmin(role),
  };

  return (
    <ProjectRoleContext.Provider value={value}>
      {children}
    </ProjectRoleContext.Provider>
  );
});

export const useProjectRole = () => useContext(ProjectRoleContext);
