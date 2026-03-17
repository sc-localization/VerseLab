import { Navigate, Outlet } from 'react-router';
import { useParams } from 'react-router';
import { observer } from 'mobx-react-lite';
import { useProjectRole } from '../contexts/ProjectContext';
import { authStore } from '../store/authStore';

/**
 * Route guard that only allows MANAGER role or global ADMIN.
 * Must be nested inside ProjectRoute (requires ProjectRoleProvider).
 */
const ManagerRoute: React.FC = observer(() => {
  const { projectId } = useParams();
  const { isManager } = useProjectRole();

  if (!isManager && !authStore.isAdmin) {
    return <Navigate to={`/projects/${String(projectId)}/workspace`} replace />;
  }

  return <Outlet />;
});

export default ManagerRoute;
