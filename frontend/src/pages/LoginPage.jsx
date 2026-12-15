import { useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm.jsx';
import PageHead from '../components/PageHead.jsx';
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

  return (
    <>
      <PageHead
        title="Log In to BugBuster Lab — Website Health Scanner"
        description="Log in to your BugBuster Lab account with email or Google to access saved sites, score trends, and downloadable PDF audit reports."
        path="/login"
      />
      <AuthForm mode="login" onSubmit={handleLogin} />
    </>
  );
}
