import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Wallet } from '@phosphor-icons/react';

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
  const [tab, setTab] = useState('login');
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [registerData, setRegisterData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(loginData.email, loginData.password);
      if (result.requires_otp) {
        navigate('/verify-otp', { state: { email: result.email } });
      } else {
        navigate('/dashboard');
      }
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(registerData.email, registerData.password, registerData.name);
      navigate('/dashboard');
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (value) => {
    setTab(value);
    setError('');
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
            <Wallet size={48} className="mx-auto text-primary mb-4" weight="duotone" />
            <h1 className="text-4xl font-light tracking-tight text-foreground">מעקב הוצאות</h1>
            <p className="mt-2 text-base text-muted-foreground">
              ניהול חכם של ההוצאות שלך
            </p>
          </div>

          <Tabs value={tab} onValueChange={switchTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 h-12" data-testid="auth-tabs">
              <TabsTrigger value="login" data-testid="login-tab" className="text-base">
                התחברות
              </TabsTrigger>
              <TabsTrigger value="register" data-testid="register-tab" className="text-base">
                הרשמה
              </TabsTrigger>
            </TabsList>

            <TabsContent value="login" className="mt-6">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <Label htmlFor="login-email" data-testid="login-email-label">
                    אימייל
                  </Label>
                  <Input
                    id="login-email"
                    data-testid="login-email-input"
                    type="email"
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="login-password" data-testid="login-password-label">
                    סיסמה
                  </Label>
                  <Input
                    id="login-password"
                    data-testid="login-password-input"
                    type="password"
                    value={loginData.password}
                    onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                    required
                    className="mt-1"
                  />
                </div>

                {error && tab === 'login' && (
                  <div
                    className="text-sm text-destructive bg-destructive/10 p-3 rounded-md"
                    data-testid="login-error-message"
                  >
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  data-testid="login-submit-button"
                  className="w-full h-11"
                  disabled={loading}
                >
                  {loading ? 'מתחבר...' : 'התחבר לחשבון'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register" className="mt-6">
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <Label htmlFor="reg-name" data-testid="register-name-label">
                    שם מלא
                  </Label>
                  <Input
                    id="reg-name"
                    data-testid="register-name-input"
                    type="text"
                    value={registerData.name}
                    onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="reg-email" data-testid="register-email-label">
                    אימייל
                  </Label>
                  <Input
                    id="reg-email"
                    data-testid="register-email-input"
                    type="email"
                    value={registerData.email}
                    onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="reg-password" data-testid="register-password-label">
                    סיסמה
                  </Label>
                  <Input
                    id="reg-password"
                    data-testid="register-password-input"
                    type="password"
                    value={registerData.password}
                    onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                    required
                    minLength={6}
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">לפחות 6 תווים</p>
                </div>

                {error && tab === 'register' && (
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
                  className="w-full h-11"
                  disabled={loading}
                >
                  {loading ? 'נרשם...' : 'צור חשבון חדש'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};
