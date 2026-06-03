import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { CaretRight, Plus, Trash, Target, Pencil } from '@phosphor-icons/react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CATEGORIES = ['מזון', 'תחבורה', 'בידור', 'קניות', 'בריאות', 'חשבונות', 'שונות'];

const COLORS = {
  'מזון': 'hsl(155, 35%, 38%)',
  'תחבורה': 'hsl(14, 63%, 57%)',
  'בידור': 'hsl(33, 75%, 55%)',
  'קניות': 'hsl(220, 35%, 50%)',
  'בריאות': 'hsl(165, 50%, 30%)',
  'חשבונות': 'hsl(340, 45%, 50%)',
  'שונות': 'hsl(45, 8%, 55%)',
};

export const Budgets = () => {
  const navigate = useNavigate();
  const [budgets, setBudgets] = useState([]);
  const [showDialog, setShowDialog] = useState(false);
  const [deleteBudgetId, setDeleteBudgetId] = useState(null);
  const [editingBudget, setEditingBudget] = useState(null);
  const [formData, setFormData] = useState({ category: '', monthly_limit: '' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadBudgets();
  }, []);

  const loadBudgets = async () => {
    try {
      const { data } = await axios.get(`${API}/budgets`, { withCredentials: true });
      setBudgets(data);
    } catch (error) {
      console.error('Error loading budgets:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(
        `${API}/budgets`,
        {
          category: formData.category,
          monthly_limit: parseFloat(formData.monthly_limit),
        },
        { withCredentials: true }
      );
      toast.success(editingBudget ? 'התקציב עודכן!' : 'התקציב נוסף!');
      setShowDialog(false);
      setFormData({ category: '', monthly_limit: '' });
      setEditingBudget(null);
      await loadBudgets();
    } catch (error) {
      toast.error('שגיאה: ' + (error.response?.data?.detail || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (budget) => {
    setEditingBudget(budget);
    setFormData({ category: budget.category, monthly_limit: budget.monthly_limit.toString() });
    setShowDialog(true);
  };

  const handleAddNew = () => {
    setEditingBudget(null);
    setFormData({ category: '', monthly_limit: '' });
    setShowDialog(true);
  };

  const handleDeleteConfirm = async () => {
    try {
      await axios.delete(`${API}/budgets/${deleteBudgetId}`, { withCredentials: true });
      toast.success('התקציב נמחק');
      setDeleteBudgetId(null);
      await loadBudgets();
    } catch (error) {
      toast.error('שגיאה: ' + (error.response?.data?.detail || error.message));
    }
  };

  const usedCategories = budgets.map((b) => b.category);
  const availableCategories = editingBudget
    ? CATEGORIES
    : CATEGORIES.filter((c) => !usedCategories.includes(c));

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/dashboard')}
              data-testid="back-to-dashboard-button"
            >
              <CaretRight size={20} className="rotate-180" />
            </Button>
            <Target size={32} weight="duotone" className="text-primary" />
            <h1 className="text-2xl font-light tracking-tight">ניהול תקציבים</h1>
          </div>
          <Button
            onClick={handleAddNew}
            disabled={availableCategories.length === 0}
            data-testid="add-budget-button"
          >
            <Plus size={20} className="mr-2" />
            הוסף תקציב
          </Button>
        </div>
      </header>

      <main className="px-6 py-8">
        <div className="mb-6 p-4 bg-accent/10 border border-accent/30 rounded-md">
          <h3 className="font-medium mb-1">איך זה עובד?</h3>
          <p className="text-sm text-muted-foreground">
            הגדר תקציב חודשי לכל קטגוריה (לדוגמה ₪2000 למזון). בדשבורד תראה מד התקדמות עם
            אזהרה כשהוצאות מתקרבות לתקציב (≥80%) או חורגות ממנו.
          </p>
        </div>

        {budgets.length === 0 ? (
          <Card className="p-12 text-center border border-border rounded-md">
            <Target size={64} className="mx-auto text-muted-foreground mb-4" weight="duotone" />
            <h3 className="text-xl font-medium mb-2">אין תקציבים מוגדרים</h3>
            <p className="text-muted-foreground mb-6">
              הוסף תקציב חודשי לקטגוריות שאתה רוצה לעקוב אחריהן.
            </p>
            <Button onClick={handleAddNew} data-testid="add-first-budget-button">
              <Plus size={20} className="mr-2" />
              הוסף תקציב ראשון
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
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
                <Card
                  key={b.id}
                  className="p-6 border border-border rounded-md"
                  data-testid={`budget-card-${b.category}`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <span
                      className="text-base px-3 py-1 rounded-md font-medium"
                      style={{ backgroundColor: COLORS[b.category] || '#999', color: 'white' }}
                    >
                      {b.category}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEdit(b)}
                        data-testid={`edit-budget-${b.category}`}
                      >
                        <Pencil size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteBudgetId(b.id)}
                        data-testid={`delete-budget-${b.category}`}
                        className="text-destructive hover:bg-destructive/10"
                      >
                        <Trash size={16} />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between mb-2">
                    <span className="text-2xl font-light">₪{b.current_spent.toFixed(0)}</span>
                    <span className="text-sm text-muted-foreground">
                      מתוך ₪{b.monthly_limit.toFixed(0)}
                    </span>
                  </div>

                  <div className="h-3 bg-muted rounded-full overflow-hidden mb-2">
                    <div
                      className="h-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{b.percentage.toFixed(0)}% שימוש</span>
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
                    {!overspent && !warning && (
                      <span className="text-primary">
                        ₪{(b.monthly_limit - b.current_spent).toFixed(0)} נשאר
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent data-testid="budget-dialog">
          <DialogHeader>
            <DialogTitle>{editingBudget ? 'עריכת תקציב' : 'הוספת תקציב חודשי'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="category">קטגוריה</Label>
              <Select
                value={formData.category}
                onValueChange={(v) => setFormData({ ...formData, category: v })}
                disabled={!!editingBudget}
              >
                <SelectTrigger data-testid="budget-category-select">
                  <SelectValue placeholder="בחר קטגוריה..." />
                </SelectTrigger>
                <SelectContent>
                  {availableCategories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="limit">סכום חודשי (₪)</Label>
              <Input
                id="limit"
                data-testid="budget-limit-input"
                type="number"
                step="50"
                min="0"
                value={formData.monthly_limit}
                onChange={(e) => setFormData({ ...formData, monthly_limit: e.target.value })}
                required
                className="mt-1"
                placeholder="2000"
              />
            </div>

            <div className="flex gap-3 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowDialog(false)}
                data-testid="cancel-budget-button"
              >
                ביטול
              </Button>
              <Button type="submit" disabled={loading || !formData.category} data-testid="submit-budget-button">
                {loading ? 'שומר...' : editingBudget ? 'עדכן' : 'הוסף'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteBudgetId} onOpenChange={(open) => !open && setDeleteBudgetId(null)}>
        <AlertDialogContent data-testid="delete-budget-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>מחיקת תקציב</AlertDialogTitle>
            <AlertDialogDescription>האם אתה בטוח שברצונך למחוק תקציב זה?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="delete-budget-cancel">ביטול</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              data-testid="delete-budget-confirm"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              מחק
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
