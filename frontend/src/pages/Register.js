import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { UserCirclePlus, GoogleLogo } from '@phosphor-icons/react';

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

export const Register = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register, googleSignIn } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await register(email, password, name);
      navigate('/dashboard');
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const handleGoogleSignIn = () => {
    googleSignIn('/dashboard');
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
            <UserCirclePlus size={48} className="mx-auto text-primary mb-4" weight="duotone" />
            <h1 className="text-4xl font-light tracking-tight text-foreground">הרשמה</h1>
            <p className="mt-2 text-base text-muted-foreground">התחל לעקוב אחר ההוצאות שלך</p>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full h-11"
            onClick={handleGoogleSignIn}
            data-testid="google-signup-button"
          >
            <GoogleLogo size={20} className="mr-2" weight="bold" />
            הירשם עם Google
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">או הירשם עם אימייל</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="name" data-testid="register-name-label">
                  שם מלא
                </Label>
                <Input
                  id="name"
                  data-testid="register-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="email" data-testid="register-email-label">
                  אימייל
                </Label>
                <Input
                  id="email"
                  data-testid="register-email-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="password" data-testid="register-password-label">
                  סיסמה
                </Label>
                <Input
                  id="password"
                  data-testid="register-password-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="mt-1"
                />
                <p className="text-xs text-muted-foreground mt-1">לפחות 6 תווים</p>
              </div>
            </div>

            {error && (
              <div
                className="text-sm text-destructive bg-destructive/10 p-3 rounded-md"
                data-testid="register-error-message"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              data-testid="register-submit-button"
              className="w-full"
              disabled={loading}
            >
              {loading ? 'נרשם...' : 'הירשם'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            כבר יש לך חשבון?{' '}
            <Link to="/login" className="text-primary hover:underline" data-testid="login-link">
              התחבר כאן
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
