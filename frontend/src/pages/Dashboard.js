import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { toast } from 'sonner';
import {
  Wallet,
  TrendUp,
  Receipt,
  CalendarDots,
  CaretLeft,
  SignOut,
  Bank,
  ArrowsClockwise,
  Gear,
} from '@phosphor-icons/react';
import { format } from 'date-fns';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const COLORS = {
  'מזון': 'hsl(155, 35%, 38%)',     // sage green
  'תחבורה': 'hsl(14, 63%, 57%)',    // terracotta
  'בידור': 'hsl(33, 75%, 55%)',     // warm amber
  'קניות': 'hsl(220, 35%, 50%)',    // steel blue
  'בריאות': 'hsl(165, 50%, 30%)',   // deep teal
  'חשבונות': 'hsl(340, 45%, 50%)',  // wine red - bold and distinct
  'שונות': 'hsl(45, 8%, 55%)',      // warm gray
};

export const Dashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scraping, setScraping] = useState(false);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange]);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = {};
      if (dateRange.from) params.start_date = format(dateRange.from, 'yyyy-MM-dd');
      if (dateRange.to) params.end_date = format(dateRange.to, 'yyyy-MM-dd');

      const [summaryRes, transactionsRes] = await Promise.all([
        axios.get(`${API}/analytics/summary`, { params, withCredentials: true }),
        axios.get(`${API}/transactions`, { params, withCredentials: true }),
      ]);

      setSummary(summaryRes.data);
      setTransactions(transactionsRes.data);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleManualScrape = async () => {
    setScraping(true);
    const scrapeToast = toast.loading('סורק חשבונות... זה עשוי לקחת עד 3 דקות');
    try {
      const { data } = await axios.post(`${API}/scrape/manual`, {}, { withCredentials: true });
      toast.dismiss(scrapeToast);

      const results = data.results || [];
      const successes = results.filter((r) => r.success);
      const failures = results.filter((r) => !r.success);

      if (successes.length > 0) {
        const totalTxns = successes.reduce((sum, r) => sum + (r.transaction_count || 0), 0);
        toast.success(`סריקה הושלמה: ${successes.length} חשבונות, ${totalTxns} עסקאות`);
      }

      failures.forEach((r) => {
        toast.error(`${r.bank_name}: ${r.error || 'סריקה נכשלה'}`, { duration: 10000 });
      });

      await loadData();
    } catch (error) {
      toast.dismiss(scrapeToast);
      const msg = error.response?.data?.detail || error.message;
      toast.error('שגיאה בסריקה: ' + msg);
    } finally {
      setScraping(false);
    }
  };

  const chartData = summary?.categories?.map((cat) => ({
    name: cat.category,
    value: cat.total,
  })) || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wallet size={32} weight="duotone" className="text-primary" />
            <h1 className="text-2xl font-light tracking-tight">מעקב הוצאות</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">שלום, {user?.name}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/accounts')}
              data-testid="manage-accounts-button"
            >
              <Bank size={18} className="mr-2" />
              ניהול חשבונות
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/settings')}
              data-testid="settings-button"
            >
              <Gear size={18} className="mr-2" />
              הגדרות
            </Button>
            <Button variant="ghost" size="sm" onClick={logout} data-testid="logout-button">
              <SignOut size={18} />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Controls */}
        <div className="flex items-center justify-between mb-6">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" data-testid="date-range-picker">
                <CalendarDots size={20} className="mr-2" />
                {dateRange.from
                  ? dateRange.to
                    ? `${format(dateRange.from, 'dd/MM/yyyy')} - ${format(dateRange.to, 'dd/MM/yyyy')}`
                    : format(dateRange.from, 'dd/MM/yyyy')
                  : 'בחר טווח תאריכים'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="range"
                selected={dateRange}
                onSelect={setDateRange}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>

          <Button onClick={handleManualScrape} disabled={scraping} data-testid="manual-scan-button">
            <ArrowsClockwise size={20} className="mr-2" />
            {scraping ? 'סורק...' : 'סריקה ידנית'}
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-12">טוען נתונים...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {/* Summary Cards */}
            <Card className="p-6 border border-border rounded-md hover:-translate-y-1 hover:shadow-sm transition-all duration-200">
              <div className="flex items-center gap-3 mb-2">
                <TrendUp size={24} className="text-accent" weight="duotone" />
                <h3 className="text-sm font-medium text-muted-foreground">סך הוצאות</h3>
              </div>
              <p className="text-3xl font-light" data-testid="total-spent">
                ₪{summary?.total_spent?.toFixed(2) || '0.00'}
              </p>
            </Card>

            <Card className="p-6 border border-border rounded-md hover:-translate-y-1 hover:shadow-sm transition-all duration-200">
              <div className="flex items-center gap-3 mb-2">
                <Receipt size={24} className="text-primary" weight="duotone" />
                <h3 className="text-sm font-medium text-muted-foreground">מספר עסקאות</h3>
              </div>
              <p className="text-3xl font-light" data-testid="transaction-count">
                {summary?.transaction_count || 0}
              </p>
            </Card>

            {/* Pie Chart */}
            <Card className="col-span-1 md:col-span-2 row-span-2 p-6 border border-border rounded-md">
              <h3 className="text-xl font-medium mb-4">הוצאות לפי קטגוריה</h3>
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(entry) => `${entry.name}: ₪${entry.value.toFixed(0)}`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[entry.name] || '#999'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => `₪${value.toFixed(2)}`} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                  אין נתונים לתצוגה
                </div>
              )}
            </Card>

            {/* Recent Transactions */}
            <Card className="col-span-1 md:col-span-3 lg:col-span-4 p-6 border border-border rounded-md">
              <h3 className="text-xl font-medium mb-4">עסקאות אחרונות</h3>
              {transactions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border text-right">
                        <th className="py-3 px-4 text-sm font-medium text-muted-foreground">תאריך</th>
                        <th className="py-3 px-4 text-sm font-medium text-muted-foreground">תיאור</th>
                        <th className="py-3 px-4 text-sm font-medium text-muted-foreground">קטגוריה</th>
                        <th className="py-3 px-4 text-sm font-medium text-muted-foreground">סכום</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.slice(0, 20).map((txn) => (
                        <tr
                          key={txn.id}
                          className="border-b border-border hover:bg-muted/50 cursor-pointer transition-all duration-200"
                          onClick={() => setSelectedTransaction(txn)}
                          data-testid={`transaction-row-${txn.id}`}
                        >
                          <td className="py-3 px-4 text-sm">{txn.date}</td>
                          <td className="py-3 px-4 text-sm">{txn.description}</td>
                          <td className="py-3 px-4 text-sm">
                            <span
                              className="inline-block px-2 py-1 rounded-md text-xs"
                              style={{
                                backgroundColor: COLORS[txn.category] || '#999',
                                color: 'white',
                              }}
                            >
                              {txn.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-sm font-medium">
                            {txn.amount < 0 ? '-' : ''}₪{Math.abs(txn.amount).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  אין עסקאות לתצוגה. הוסף חשבונות בנק ובצע סריקה.
                </div>
              )}
            </Card>
          </div>
        )}
      </main>

      {/* Transaction Detail Dialog */}
      <Dialog open={!!selectedTransaction} onOpenChange={() => setSelectedTransaction(null)}>
        <DialogContent data-testid="transaction-detail-dialog">
          <DialogHeader>
            <DialogTitle>פרטי עסקה</DialogTitle>
          </DialogHeader>
          {selectedTransaction && (
            <div className="space-y-4">
              <div>
                <div className="text-sm text-muted-foreground">תאריך</div>
                <div className="text-base">{selectedTransaction.date}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">תיאור</div>
                <div className="text-base">{selectedTransaction.description}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">קטגוריה</div>
                <div className="text-base">{selectedTransaction.category}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">סכום</div>
                <div className="text-xl font-medium">
                  {selectedTransaction.amount < 0 ? '-' : ''}₪
                  {Math.abs(selectedTransaction.amount).toFixed(2)} {selectedTransaction.currency}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
