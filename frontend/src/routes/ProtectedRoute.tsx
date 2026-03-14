import { Navigate } from 'react-router';
import { observer } from 'mobx-react-lite';
import { authStore } from '../store/authStore';
import AppLayout from '../components/layout/AppLayout';

const ProtectedRoute = observer(() => {
  if (!authStore.isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  return <AppLayout />;
});

export default ProtectedRoute;
