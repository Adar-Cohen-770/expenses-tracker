import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { CaretRight, Plus, Trash, LockKey, Bank as BankIcon, Sparkle } from '@phosphor-icons/react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ISRAELI_BANKS = [
  { id: 'leumi', name: 'בנק לאומי' },
  { id: 'hapoalim', name: 'בנק הפועלים' },
  { id: 'discount', name: 'בנק דיסקונט' },
  { id: 'mizrahi', name: 'בנק מזרחי טפחות' },
  { id: 'beinleumi', name: 'בנק בינלאומי' },
  { id: 'massad', name: 'בנק מסד' },
  { id: 'max', name: 'כרטיס מאקס' },
  { id: 'visaCal', name: 'כאל ויזה' },
  { id: 'isracard', name: 'ישראכרט' },
  { id: 'amex', name: 'אמריקן אקספרס' },
];

export const Accounts = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    bank_name: '',
    company_id: '',
    username: '',
    password: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const { data } = await axios.get(`${API}/accounts`, { withCredentials: true });
      setAccounts(data);
    } catch (error) {
      console.error('Error loading accounts:', error);
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await axios.post(`${API}/accounts`, formData, { withCredentials: true });
      setShowAddDialog(false);
      setFormData({ bank_name: '', company_id: '', username: '', password: '' });
      await loadAccounts();
    } catch (error) {
      setError(error.response?.data?.detail || error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (accountId) => {
    if (!window.confirm('האם אתה בטוח שברצונך למחוק חשבון זה?')) return;

    try {
      await axios.delete(`${API}/accounts/${accountId}`, { withCredentials: true });
      await loadAccounts();
    } catch (error) {
      alert('שגיאה במחיקת חשבון: ' + (error.response?.data?.detail || error.message));
    }
  };

  const handleCreateDemoAccount = async () => {
    setLoading(true);
    try {
      await axios.post(`${API}/accounts/demo`, {}, { withCredentials: true });
      toast.success('חשבון דמו נוצר עם 60 עסקאות לדוגמה!');
      await loadAccounts();
    } catch (error) {
      toast.error('שגיאה: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleBankSelect = (value) => {
    const bank = ISRAELI_BANKS.find((b) => b.id === value);
    setFormData({ ...formData, company_id: value, bank_name: bank?.name || '' });
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/dashboard')}
              data-testid="back-to-dashboard-button"
            >
              <CaretRight size={20} className="rotate-180" />
            </Button>
            <BankIcon size={32} weight="duotone" className="text-primary" />
            <h1 className="text-2xl font-light tracking-tight">ניהול חשבונות</h1>
          </div>
          <Button onClick={() => setShowAddDialog(true)} data-testid="add-account-button">
            <Plus size={20} className="mr-2" />
            הוסף חשבון
          </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6 p-4 bg-accent/10 border border-accent/30 rounded-md flex items-start gap-3">
          <Sparkle size={24} className="text-accent flex-shrink-0 mt-1" weight="duotone" />
          <div className="flex-1">
            <h3 className="font-medium mb-1">מפחד להוסיף נתונים אמיתיים?</h3>
            <p className="text-sm text-muted-foreground mb-3">
              צור חשבון דמו עם 60 עסקאות מדומות לדוגמה כדי לראות איך המערכת עובדת. ללא צורך בפרטי בנק אמיתיים.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCreateDemoAccount}
              disabled={loading}
              data-testid="create-demo-account-button"
            >
              <Sparkle size={16} className="mr-2" weight="duotone" />
              {loading ? 'יוצר...' : 'צור חשבון דמו'}
            </Button>
          </div>
        </div>

        <div className="mb-6 p-4 bg-muted/30 border border-border rounded-md flex items-start gap-3">
          <LockKey size={24} className="text-primary flex-shrink-0 mt-1" weight="duotone" />
          <div>
            <h3 className="font-medium mb-1">אבטחה והצפנה</h3>
            <p className="text-sm text-muted-foreground">
              כל פרטי ההתחברות שלך מוצפנים באופן מאובטח ומאוחסנים במאגר הנתונים. אנחנו לא משתפים אותם עם צד שלישי.
            </p>
          </div>
        </div>

        {accounts.length === 0 ? (
          <Card className="p-12 text-center border border-border rounded-md">
            <BankIcon size={64} className="mx-auto text-muted-foreground mb-4" weight="duotone" />
            <h3 className="text-xl font-medium mb-2">אין חשבונות מחוברים</h3>
            <p className="text-muted-foreground mb-6">
              הוסף את חשבונות הבנק וכרטיסי האשראי שלך כדי להתחיל לעקוב אחר הוצאות.
            </p>
            <Button onClick={() => setShowAddDialog(true)} data-testid="add-first-account-button">
              <Plus size={20} className="mr-2" />
              הוסף חשבון ראשון
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {accounts.map((account) => (
              <Card
                key={account.id}
                className="p-6 border border-border rounded-md hover:-translate-y-1 hover:shadow-sm transition-all duration-200"
                data-testid={`account-card-${account.id}`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    {account.is_demo ? (
                      <Sparkle size={32} weight="duotone" className="text-accent" />
                    ) : (
                      <BankIcon size={32} weight="duotone" className="text-primary" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium">{account.bank_name}</h3>
                        {account.is_demo && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-accent/20 text-accent font-medium" data-testid={`demo-badge-${account.id}`}>
                            דמו
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{account.username}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteAccount(account.id)}
                    data-testid={`delete-account-${account.id}`}
                  >
                    <Trash size={18} className="text-destructive" />
                  </Button>
                </div>
                <div className="text-xs text-muted-foreground">
                  נוסף בתאריך: {new Date(account.created_at).toLocaleDateString('he-IL')}
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Add Account Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent data-testid="add-account-dialog">
          <DialogHeader>
            <DialogTitle>הוספת חשבון בנק / כרטיס אשראי</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddAccount} className="space-y-4">
            <div>
              <Label htmlFor="bank" data-testid="bank-select-label">
                בחר בנק / חברת אשראי
              </Label>
              <Select onValueChange={handleBankSelect} value={formData.company_id}>
                <SelectTrigger data-testid="bank-select-trigger">
                  <SelectValue placeholder="בחר..." />
                </SelectTrigger>
                <SelectContent>
                  {ISRAELI_BANKS.map((bank) => (
                    <SelectItem key={bank.id} value={bank.id}>
                      {bank.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="username" data-testid="username-label">
                שם משתמש / תעודת זהות
              </Label>
              <Input
                id="username"
                data-testid="username-input"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                required
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="password" data-testid="password-label">
                סיסמה
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  data-testid="password-input"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  className="mt-1"
                />
                <LockKey
                  size={20}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  weight="duotone"
                />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                הסיסמה מוצפנת באופן מאובטח
              </p>
            </div>

            {error && (
              <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md" data-testid="add-account-error">
                {error}
              </div>
            )}

            <div className="flex gap-3 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddDialog(false)}
                data-testid="cancel-add-account"
              >
                ביטול
              </Button>
              <Button type="submit" disabled={loading} data-testid="submit-add-account">
                {loading ? 'שומר...' : 'הוסף חשבון'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
