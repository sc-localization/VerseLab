import { Navigate, Outlet } from 'react-router';
import { observer } from 'mobx-react-lite';
import { authStore } from '../store/authStore';

const AdminRoute = observer(() => {
  if (!authStore.isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
});

export default AdminRoute;
