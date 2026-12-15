import { useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm.jsx';
import PageHead from '../components/PageHead.jsx';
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

  return (
    <>
      <PageHead
        title="Create Free Account — BugBuster Lab"
        description="Sign up free for BugBuster Lab using email or Google to save websites, track score history, and generate Gemini frontend fix code."
        path="/signup"
      />
      <AuthForm mode="signup" onSubmit={handleSignup} />
    </>
  );
}
