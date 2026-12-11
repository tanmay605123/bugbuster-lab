import { useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Page 5: Log in Page.
 */
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async ({ email, password, remember }) => {
    await login({ email, password, remember });
    navigate('/my-sites');
  };

  return <AuthForm mode="login" onSubmit={handleLogin} />;
}
