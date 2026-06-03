import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ShieldCheck } from '@phosphor-icons/react';

function formatApiErrorDetail(detail) {
  if (detail == null) return 'משהו השתבש.';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail))
    return detail.map((e) => (e && typeof e.msg === 'string' ? e.msg : JSON.stringify(e))).join(' ');
  if (detail && typeof detail.msg === 'string') return detail.msg;
  return String(detail);
}

export const OtpVerify = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { verifyOtp, resendOtp } = useAuth();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const email = location.state?.email;

  useEffect(() => {
    if (!email) {
      navigate('/login');
    }
  }, [email, navigate]);

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifyOtp(email, otp);
      navigate('/dashboard');
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError('');
    try {
      await resendOtp(email);
      setResent(true);
      setCountdown(60);
      setTimeout(() => setResent(false), 3000);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setResending(false);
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
            <ShieldCheck size={48} className="mx-auto text-primary mb-4" weight="duotone" />
            <h1 className="text-4xl font-light tracking-tight text-foreground">אימות דו-שלבי</h1>
            <p className="mt-2 text-base text-muted-foreground">
              שלחנו קוד בן 6 ספרות לאימייל
              <br />
              <span className="text-foreground font-medium">{email}</span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <Label htmlFor="otp" data-testid="otp-input-label">
                קוד אימות
              </Label>
              <Input
                id="otp"
                data-testid="otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                required
                className="mt-1 text-center text-2xl tracking-[0.5em] font-mono"
                placeholder="000000"
                autoFocus
              />
            </div>

            {error && (
              <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md" data-testid="otp-error-message">
                {error}
              </div>
            )}

            {resent && (
              <div className="text-sm text-primary bg-primary/10 p-3 rounded-md" data-testid="otp-resent-message">
                קוד חדש נשלח!
              </div>
            )}

            <Button
              type="submit"
              data-testid="verify-otp-button"
              className="w-full"
              disabled={loading || otp.length !== 6}
            >
              {loading ? 'מאמת...' : 'אמת קוד'}
            </Button>
          </form>

          <div className="text-center space-y-2">
            <p className="text-sm text-muted-foreground">
              לא קיבלת את הקוד?{' '}
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || countdown > 0}
                className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-not-allowed"
                data-testid="resend-otp-button"
              >
                {countdown > 0 ? `שלח שוב בעוד ${countdown} שניות` : resending ? 'שולח...' : 'שלח שוב'}
              </button>
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-sm text-muted-foreground hover:text-foreground hover:underline"
              data-testid="back-to-login-button"
            >
              חזור להתחברות
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
