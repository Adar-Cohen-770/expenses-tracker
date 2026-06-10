import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { CaretRight, EnvelopeSimple, User } from '@phosphor-icons/react';

export const Settings = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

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
                <EnvelopeSimple size={18} weight="duotone" />
                אימייל וסיסמה
              </span>
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
};
