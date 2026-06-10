import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Input } from '../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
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
  Target,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import { format, startOfMonth, endOfMonth, subMonths, parseISO } from 'date-fns';
import { he } from 'date-fns/locale';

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
  const [comparison, setComparison] = useState(null);
  const [dateRange, setDateRange] = useState({ from: null, to: null });
  const [selectedMonths, setSelectedMonths] = useState([]);
  const [filterMode, setFilterMode] = useState('range');
  const [monthlyData, setMonthlyData] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scraping, setScraping] = useState(false);
  // Search & filter states for transactions table
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');

  useEffect(() => {
    loadData();
    loadMonthly();
    loadBudgets();
    loadComparison();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, selectedMonths, filterMode]);

  // Reload transactions when filters change
  useEffect(() => {
    const handler = setTimeout(() => {
      loadTransactionsWithFilters();
    }, 300);
    return () => clearTimeout(handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filterCategory, minAmount, maxAmount]);

  const loadComparison = async () => {
    try {
      const { data } = await axios.get(`${API}/analytics/comparison`, { withCredentials: true });
      setComparison(data);
    } catch (error) {
      console.error('Error loading comparison:', error);
    }
  };

  const loadTransactionsWithFilters = async () => {
    try {
      const params = getActiveDateParams();
      if (searchTerm) params.search = searchTerm;
      if (filterCategory && filterCategory !== 'all') params.category = filterCategory;
      if (minAmount) params.min_amount = parseFloat(minAmount);
      if (maxAmount) params.max_amount = parseFloat(maxAmount);
      const { data } = await axios.get(`${API}/transactions`, { params, withCredentials: true });
      setTransactions(data);
    } catch (error) {
      console.error('Error filtering transactions:', error);
    }
  };

  const loadBudgets = async () => {
    try {
      const { data } = await axios.get(`${API}/budgets`, { withCredentials: true });
      setBudgets(data);
    } catch (error) {
      console.error('Error loading budgets:', error);
    }
  };

  const loadMonthly = async () => {
    try {
      const { data } = await axios.get(`${API}/analytics/monthly`, { withCredentials: true });
      const monthsWithData = (data.months || []).map((m) => ({
        ...m,
        label: format(parseISO(m.month + '-01'), 'MMM yy', { locale: he }),
      }));
      setMonthlyData(monthsWithData);
    } catch (error) {
      console.error('Error loading monthly data:', error);
    }
  };

  const getActiveDateParams = () => {
    if (filterMode === 'month' && selectedMonths.length > 0) {
      const sorted = [...selectedMonths].sort((a, b) => a.getTime() - b.getTime());
      return {
        start_date: format(startOfMonth(sorted[0]), 'yyyy-MM-dd'),
        end_date: format(endOfMonth(sorted[sorted.length - 1]), 'yyyy-MM-dd'),
      };
    }
    if (filterMode === 'range') {
      const params = {};
      if (dateRange.from) params.start_date = format(dateRange.from, 'yyyy-MM-dd');
      if (dateRange.to) params.end_date = format(dateRange.to, 'yyyy-MM-dd');
      return params;
    }
    return {};
  };

  const toggleMonth = (monthDate) => {
    const monthKey = format(monthDate, 'yyyy-MM');
    setSelectedMonths((prev) => {
      const exists = prev.some((m) => format(m, 'yyyy-MM') === monthKey);
      if (exists) {
        return prev.filter((m) => format(m, 'yyyy-MM') !== monthKey);
      }
      return [...prev, monthDate];
    });
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const params = getActiveDateParams();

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

  const handleDateRangeSelect = (range) => {
    // Handle clicking same date - treat as single day selection (from = to)
    if (range?.from && !range?.to) {
      setDateRange({ from: range.from, to: range.from });
    } else if (range) {
      setDateRange(range);
    } else {
      setDateRange({ from: null, to: null });
    }
  };

  const filterLabel = () => {
    if (filterMode === 'all') return 'כל הזמן';
    if (filterMode === 'month' && selectedMonths.length > 0) {
      if (selectedMonths.length === 1) {
        return format(selectedMonths[0], 'MMMM yyyy', { locale: he });
      }
      return `${selectedMonths.length} חודשים`;
    }
    if (filterMode === 'range') {
      if (!dateRange.from) return 'בחר טווח';
      if (!dateRange.to || dateRange.from.getTime() === dateRange.to.getTime()) {
        return format(dateRange.from, 'dd/MM/yyyy');
      }
      return `${format(dateRange.from, 'dd/MM/yyyy')} - ${format(dateRange.to, 'dd/MM/yyyy')}`;
    }
    return 'בחר תאריך';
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
        <div className="px-6 py-4 flex items-center justify-between">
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

      <main className="px-6 py-8">
        {/* Month Comparison Card - Smart Insight */}
        {comparison && comparison.previous_month_total > 0 && (
          <Card className="mb-6 p-5 border border-border rounded-md bg-gradient-to-r from-primary/5 to-accent/5" data-testid="comparison-card">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-md ${comparison.change > 0 ? 'bg-destructive/10' : 'bg-primary/10'}`}>
                  <TrendUp
                    size={28}
                    weight="duotone"
                    className={comparison.change > 0 ? 'text-destructive' : 'text-primary'}
                    style={comparison.change < 0 ? { transform: 'rotate(180deg)' } : {}}
                  />
                </div>
                <div>
                  <h3 className="text-lg font-medium">השוואה לחודש קודם</h3>
                  <p className="text-sm text-muted-foreground">
                    החודש הוצאת{' '}
                    <span className="font-medium text-foreground">
                      ₪{comparison.current_month_total.toFixed(0)}
                    </span>
                    {' '}לעומת{' '}
                    <span className="font-medium text-foreground">
                      ₪{comparison.previous_month_total.toFixed(0)}
                    </span>
                    {' '}בחודש שעבר
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="text-center">
                  <div className={`text-3xl font-light ${comparison.change > 0 ? 'text-destructive' : 'text-primary'}`} data-testid="comparison-change-percent">
                    {comparison.change > 0 ? '↑' : '↓'} {Math.abs(comparison.change_percent).toFixed(0)}%
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {comparison.change > 0 ? `+₪${comparison.change.toFixed(0)}` : `₪${comparison.change.toFixed(0)}`}
                  </div>
                </div>

                {comparison.top_category && (
                  <div className="border-r border-border pr-6">
                    <div className="text-xs text-muted-foreground mb-1">הקטגוריה הגדולה</div>
                    <span
                      className="inline-block px-3 py-1 rounded-md text-sm font-medium"
                      style={{ backgroundColor: COLORS[comparison.top_category] || '#999', color: 'white' }}
                      data-testid="comparison-top-category"
                    >
                      {comparison.top_category}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {comparison.categories && comparison.categories.length > 0 && (
              <div className="mt-4 pt-4 border-t border-border">
                <div className="text-xs text-muted-foreground mb-2">השינויים הגדולים ביותר:</div>
                <div className="flex flex-wrap gap-2">
                  {comparison.categories.slice(0, 5).map((cat) => (
                    <div
                      key={cat.category}
                      className="flex items-center gap-2 px-3 py-1.5 bg-background border border-border rounded-md text-sm"
                      data-testid={`comparison-cat-${cat.category}`}
                    >
                      <span
                        className="px-2 py-0.5 rounded text-xs font-medium"
                        style={{ backgroundColor: COLORS[cat.category] || '#999', color: 'white' }}
                      >
                        {cat.category}
                      </span>
                      <span className={cat.change > 0 ? 'text-destructive' : 'text-primary'}>
                        {cat.change > 0 ? '+' : ''}₪{cat.change.toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}
        {/* Controls */}
        <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" data-testid="date-range-picker">
                <CalendarDots size={20} className="mr-2" />
                {filterLabel()}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Tabs value={filterMode} onValueChange={setFilterMode} className="w-full">
                <TabsList className="grid w-full grid-cols-3 rounded-none">
                  <TabsTrigger value="range" data-testid="filter-tab-range">טווח</TabsTrigger>
                  <TabsTrigger value="month" data-testid="filter-tab-month">חודש</TabsTrigger>
                  <TabsTrigger value="all" data-testid="filter-tab-all">הכל</TabsTrigger>
                </TabsList>
                <TabsContent value="range" className="m-0">
                  <Calendar
                    mode="range"
                    selected={dateRange}
                    onSelect={handleDateRangeSelect}
                    numberOfMonths={2}
                  />
                </TabsContent>
                <TabsContent value="month" className="m-0 p-4">
                  <div className="text-xs text-muted-foreground mb-3 text-center">
                    לחץ על כמה חודשים לבחור מספר חודשים
                  </div>
                  <div className="grid grid-cols-3 gap-2 max-w-xs">
                    {Array.from({ length: 12 }, (_, i) => {
                      const monthDate = subMonths(new Date(), i);
                      const monthKey = format(monthDate, 'yyyy-MM');
                      const isSelected = selectedMonths.some(
                        (m) => format(m, 'yyyy-MM') === monthKey
                      );
                      return (
                        <Button
                          key={i}
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => toggleMonth(monthDate)}
                          data-testid={`month-button-${i}`}
                          className="text-xs"
                        >
                          {format(monthDate, 'MMM yy', { locale: he })}
                        </Button>
                      );
                    })}
                  </div>
                  {selectedMonths.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedMonths([])}
                      className="mt-3 w-full text-xs"
                      data-testid="clear-months-button"
                    >
                      נקה בחירה
                    </Button>
                  )}
                </TabsContent>
                <TabsContent value="all" className="m-0 p-6 text-center text-sm text-muted-foreground">
                  מציג נתונים מכל הזמן
                </TabsContent>
              </Tabs>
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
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
            <Card className="col-span-1 md:col-span-2 lg:col-span-2 p-6 border border-border rounded-md">
              <h3 className="text-xl font-medium mb-4">הוצאות לפי קטגוריה</h3>
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={340}>
                  <PieChart margin={{ top: 30, right: 80, bottom: 30, left: 80 }}>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="45%"
                      labelLine={true}
                      label={(entry) => `${entry.name}: ₪${entry.value.toFixed(0)}`}
                      outerRadius={75}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[entry.name] || '#999'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => `₪${value.toFixed(2)}`} />
                    <Legend verticalAlign="bottom" height={36} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[340px] flex items-center justify-center text-muted-foreground">
                  אין נתונים לתצוגה
                </div>
              )}
            </Card>

            {/* Monthly Comparison Bar Chart */}
            <Card className="col-span-1 md:col-span-2 lg:col-span-2 p-6 border border-border rounded-md">
              <h3 className="text-xl font-medium mb-4">הוצאות לפי חודש</h3>
              {monthlyData.length > 0 && monthlyData.some((m) => m.total > 0) ? (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={monthlyData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(40, 12%, 88%)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: 'hsl(220, 9%, 46%)' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'hsl(220, 9%, 46%)' }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) =>
                        value >= 1000 ? `${(value / 1000).toFixed(0)}K` : value
                      }
                    />
                    <Tooltip
                      formatter={(value) => [`₪${value.toFixed(2)}`, 'סך הוצאות']}
                      labelFormatter={(label) => `חודש: ${label}`}
                      contentStyle={{
                        backgroundColor: 'hsl(40, 14%, 97%)',
                        border: '1px solid hsl(40, 12%, 88%)',
                        borderRadius: '6px',
                      }}
                    />
                    <Bar
                      dataKey="total"
                      fill="hsl(155, 35%, 38%)"
                      radius={[4, 4, 0, 0]}
                      data-testid="monthly-bar-chart"
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[280px] flex items-center justify-center text-muted-foreground text-sm">
                  אין נתונים מספיקים להשוואה חודשית
                </div>
              )}
            </Card>

            {/* Budgets Card */}
            <Card className="col-span-1 md:col-span-2 lg:col-span-2 p-6 border border-border rounded-md" data-testid="budgets-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-medium">תקציבים (30 ימים אחרונים)</h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/budgets')}
                  data-testid="manage-budgets-button"
                >
                  <Target size={16} className="mr-2" />
                  נהל
                </Button>
              </div>
              {budgets.length > 0 ? (
                <div className="space-y-3 max-h-[280px] overflow-y-auto">
                  {budgets.map((b) => {
                    const pct = Math.min(b.percentage, 100);
                    const overspent = b.percentage > 100;
                    const warning = b.percentage >= 80 && b.percentage <= 100;
                    const barColor = overspent
                      ? 'hsl(0, 70%, 50%)'
                      : warning
                      ? 'hsl(33, 75%, 55%)'
                      : COLORS[b.category] || 'hsl(155, 35%, 38%)';
                    return (
                      <div
                        key={b.id}
                        className="p-3 border border-border rounded-md"
                        data-testid={`budget-${b.category}`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span
                            className="text-xs px-2 py-0.5 rounded-md font-medium"
                            style={{ backgroundColor: COLORS[b.category] || '#999', color: 'white' }}
                          >
                            {b.category}
                          </span>
                          <span className="text-sm">
                            <span className="font-medium">₪{b.current_spent.toFixed(0)}</span>
                            <span className="text-muted-foreground"> / ₪{b.monthly_limit.toFixed(0)}</span>
                          </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: barColor }}
                          />
                        </div>
                        <div className="flex justify-between text-xs mt-1">
                          <span className="text-muted-foreground">{b.percentage.toFixed(0)}%</span>
                          {overspent && (
                            <span className="font-medium text-destructive">
                              חריגה: ₪{(b.current_spent - b.monthly_limit).toFixed(0)}
                            </span>
                          )}
                          {warning && (
                            <span className="font-medium" style={{ color: 'hsl(33, 75%, 45%)' }}>
                              קרוב לחריגה
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Target size={48} className="mx-auto text-muted-foreground mb-3" weight="duotone" />
                  <p className="text-muted-foreground text-sm mb-3">
                    הגדר תקציב חודשי לקטגוריות
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate('/budgets')}
                    data-testid="setup-budget-button"
                  >
                    <Target size={16} className="mr-2" />
                    הוסף תקציב ראשון
                  </Button>
                </div>
              )}
            </Card>

            {/* Recent Transactions */}
            <Card className="col-span-1 md:col-span-2 lg:col-span-4 p-6 border border-border rounded-md">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                <h3 className="text-xl font-medium">עסקאות אחרונות</h3>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <MagnifyingGlass size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      data-testid="transactions-search-input"
                      type="text"
                      placeholder="חפש לפי תיאור..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pr-9 w-48 h-9"
                    />
                  </div>
                  <Select value={filterCategory} onValueChange={setFilterCategory}>
                    <SelectTrigger className="w-36 h-9" data-testid="filter-category-select">
                      <SelectValue placeholder="קטגוריה" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">כל הקטגוריות</SelectItem>
                      {['מזון', 'תחבורה', 'בידור', 'קניות', 'בריאות', 'חשבונות', 'שונות'].map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    data-testid="min-amount-input"
                    type="number"
                    placeholder="מ-₪"
                    value={minAmount}
                    onChange={(e) => setMinAmount(e.target.value)}
                    className="w-24 h-9"
                  />
                  <Input
                    data-testid="max-amount-input"
                    type="number"
                    placeholder="עד ₪"
                    value={maxAmount}
                    onChange={(e) => setMaxAmount(e.target.value)}
                    className="w-24 h-9"
                  />
                  {(searchTerm || filterCategory !== 'all' || minAmount || maxAmount) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchTerm('');
                        setFilterCategory('all');
                        setMinAmount('');
                        setMaxAmount('');
                      }}
                      data-testid="clear-filters-button"
                    >
                      נקה
                    </Button>
                  )}
                </div>
              </div>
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
