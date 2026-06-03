import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../components/ui/dialog';
import { CaretRight, ShieldCheck, EnvelopeSimple, GoogleLogo, User } from '@phosphor-icons/react';

function formatApiErrorDetail(detail) {
  if (detail == null) return 'משהו השתבש.';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail))
    return detail.map((e) => (e && typeof e.msg === 'string' ? e.msg : JSON.stringify(e))).join(' ');
  return String(detail);
}

export const Settings = () => {
  const navigate = useNavigate();
  const { user, enable2FA, disable2FA } = useAuth();
  const [showDialog, setShowDialog] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'enable' | 'disable'

  const isGoogleUser = user?.auth_provider === 'google';

  const handleToggle2FA = () => {
    setError('');
    setPassword('');
    setPendingAction(user.two_fa_enabled ? 'disable' : 'enable');
    setShowDialog(true);
  };

  const handleConfirm = async () => {
    setError('');
    setLoading(true);
    try {
      if (pendingAction === 'enable') {
        await enable2FA(password);
      } else {
        await disable2FA(password);
      }
      setShowDialog(false);
      setPassword('');
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/dashboard')}
            data-testid="back-to-dashboard-button"
          >
            <CaretRight size={20} className="rotate-180" />
          </Button>
          <h1 className="text-2xl font-light tracking-tight">הגדרות</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        {/* Profile Card */}
        <Card className="p-6 border border-border rounded-md">
          <div className="flex items-center gap-3 mb-4">
            <User size={24} weight="duotone" className="text-primary" />
            <h2 className="text-xl font-medium">פרופיל</h2>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center py-2 border-b border-border">
              <span className="text-muted-foreground text-sm">שם</span>
              <span className="font-medium" data-testid="profile-name">
                {user?.name}
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-border">
              <span className="text-muted-foreground text-sm">אימייל</span>
              <span className="font-medium" data-testid="profile-email">
                {user?.email}
              </span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-muted-foreground text-sm">שיטת התחברות</span>
              <span className="flex items-center gap-2 font-medium" data-testid="profile-auth-provider">
                {isGoogleUser ? (
                  <>
                    <GoogleLogo size={18} weight="bold" />
                    Google
                  </>
                ) : (
                  <>
                    <EnvelopeSimple size={18} weight="duotone" />
                    אימייל וסיסמה
                  </>
                )}
              </span>
            </div>
          </div>
        </Card>

        {/* Security Card */}
        <Card className="p-6 border border-border rounded-md">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck size={24} weight="duotone" className="text-primary" />
            <h2 className="text-xl font-medium">אבטחה</h2>
          </div>

          <div className="flex items-center justify-between py-3 border-t border-border">
            <div>
              <div className="font-medium">אימות דו-שלבי (2FA)</div>
              <div className="text-sm text-muted-foreground mt-1">
                שלח קוד אימות לאימייל בכל התחברות לאבטחה משופרת
              </div>
            </div>
            <Switch
              checked={user?.two_fa_enabled || false}
              onCheckedChange={handleToggle2FA}
              data-testid="2fa-toggle"
            />
          </div>
        </Card>
      </main>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent data-testid="2fa-confirm-dialog">
          <DialogHeader>
            <DialogTitle>
              {pendingAction === 'enable' ? 'הפעלת אימות דו-שלבי' : 'ביטול אימות דו-שלבי'}
            </DialogTitle>
            <DialogDescription>
              {pendingAction === 'enable'
                ? 'הזן את הסיסמה שלך כדי להפעיל אימות דו-שלבי.'
                : 'הזן את הסיסמה שלך כדי לבטל אימות דו-שלבי.'}
              {isGoogleUser && ' (משתמשי Google: השאר ריק)'}
            </DialogDescription>
          </DialogHeader>

          {!isGoogleUser && (
            <div>
              <Label htmlFor="confirm-password">סיסמה</Label>
              <Input
                id="confirm-password"
                data-testid="confirm-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1"
                autoFocus
              />
            </div>
          )}

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md" data-testid="2fa-error">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setShowDialog(false)} data-testid="cancel-2fa-button">
              בטל
            </Button>
            <Button onClick={handleConfirm} disabled={loading} data-testid="confirm-2fa-button">
              {loading ? 'שומר...' : pendingAction === 'enable' ? 'הפעל' : 'בטל'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
