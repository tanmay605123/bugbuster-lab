import { useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Page 6: Sign up Page.
 */
export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const handleSignup = async ({ name, email, password }) => {
    await signup({ name, email, password });
    navigate('/my-sites');
  };

  return <AuthForm mode="signup" onSubmit={handleSignup} />;
}
