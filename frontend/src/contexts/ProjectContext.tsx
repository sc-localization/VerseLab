import { createContext, useContext } from 'react';
import { observer } from 'mobx-react-lite';

interface ProjectRoleContextValue {
  role: string | null;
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
  role: string;
  children: React.ReactNode;
}> = observer(({ role, children }) => {
  const value: ProjectRoleContextValue = {
    role,
    isManager: role === 'MANAGER' || role === 'ADMIN',
    isEditor: role === 'EDITOR',
    isAdmin: role === 'ADMIN',
  };

  return (
    <ProjectRoleContext.Provider value={value}>
      {children}
    </ProjectRoleContext.Provider>
  );
});

export const useProjectRole = () => useContext(ProjectRoleContext);
