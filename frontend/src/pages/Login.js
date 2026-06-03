import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { LockKey } from '@phosphor-icons/react';

function formatApiErrorDetail(detail) {
  if (detail == null) return 'משהו השתבש. אנא נסה שנית.';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === 'string' ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(' ');
  if (detail && typeof detail.msg === 'string') return detail.msg;
  return String(detail);
}

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div
        className="hidden lg:flex lg:w-1/2 bg-cover bg-center"
        style={{
          backgroundImage:
            'url(https://static.prod-images.emergentagent.com/jobs/acaf8480-aa4f-435c-b11c-2de39044c0d5/images/28725e17cb61173540e73a1ae1d615d051aa120414a4cd1e3c2f9683abddc2cb.png)',
        }}
      />
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <LockKey size={48} className="mx-auto text-primary mb-4" weight="duotone" />
            <h1 className="text-4xl font-light tracking-tight text-foreground">התחברות</h1>
            <p className="mt-2 text-base text-muted-foreground">ברוכים השבים למעקב ההוצאות שלכם</p>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="email" data-testid="login-email-label">
                  אימייל
                </Label>
                <Input
                  id="email"
                  data-testid="login-email-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="password" data-testid="login-password-label">
                  סיסמה
                </Label>
                <Input
                  id="password"
                  data-testid="login-password-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
            </div>

            {error && (
              <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md" data-testid="login-error-message">
                {error}
              </div>
            )}

            <Button
              type="submit"
              data-testid="login-submit-button"
              className="w-full"
              disabled={loading}
            >
              {loading ? 'מתחבר...' : 'התחבר'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            אין לך חשבון?{' '}
            <Link to="/register" className="text-primary hover:underline" data-testid="register-link">
              הירשם כאן
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
