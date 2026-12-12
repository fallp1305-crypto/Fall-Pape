import React, { useEffect, useState } from 'react';
import { Ban, CheckCircle, ShieldAlert, Store, Users } from 'lucide-react';
import type { BusinessCategory, Currency, Order, ReportItem, Shop, UserProfile } from '../types';
import { formatMoney } from '../i18n';
import { apiFetch, safeJson } from '../utils/api';

interface AdminDashboardProps {
  currentUser: UserProfile | null;
  authToken: string;
  currency: Currency;
  onRefreshMarketplace: () => void;
}

interface AdminOverview {
  users: UserProfile[];
  shops: Shop[];
  orders: Order[];
  reports: ReportItem[];
  categories: BusinessCategory[];
  stats: {
    usersCount: number;
    shopsCount: number;
    productsCount: number;
    ordersCount: number;
    totalRevenue: number;
  };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  authToken,
  currency,
  onRefreshMarketplace,
}) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [newCatFr, setNewCatFr] = useState('');

  const loadAdmin = async () => {
    if (!authToken) return;
    try {
      const resp = await apiFetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await safeJson<AdminOverview & { error?: string }>(resp);
      if (!resp.ok) throw new Error(json.error || 'Accès refusé.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement admin.');
    }
  };

  useEffect(() => {
    loadAdmin();
  }, [authToken]);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 mx-auto text-amber-600" />
        <h2 className="text-xl font-bold">Accès Administrateur</h2>
        <p className="text-xs text-stone-500">
          Connectez-vous avec le compte administrateur ({'papef4261@gmail.com'}) pour gérer les utilisateurs, vérifier les commerçants et traiter les signalements.
        </p>
      </div>
    );
  }

  if (error) {
    return <div className="max-w-4xl mx-auto p-6 text-sm text-red-600">{error}</div>;
  }

  if (!data) {
    return <div className="max-w-4xl mx-auto p-6 text-sm text-stone-500">Chargement du tableau de bord…</div>;
  }

  const toggleUserStatus = async (user: UserProfile) => {
    try {
      await apiFetch(`/api/admin/users/${user.uid}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status: user.status === 'active' ? 'suspended' : 'active' }),
      });
      loadAdmin();
    } catch {
      setError('Erreur lors de la mise à jour utilisateur.');
    }
  };

  const updateShop = async (shop: Shop, patch: Partial<Shop>) => {
    try {
      await apiFetch(`/api/admin/shops/${shop.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      loadAdmin();
      onRefreshMarketplace();
    } catch {
      setError('Erreur lors de la mise à jour boutique.');
    }
  };

  const resolveReport = async (repId: string, status: 'resolved' | 'dismissed') => {
    try {
      await apiFetch(`/api/admin/reports/${repId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      loadAdmin();
    } catch {
      setError('Erreur lors du traitement du signalement.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatFr.trim()) return;
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ labelFr: newCatFr }),
      });
      setNewCatFr('');
      loadAdmin();
      onRefreshMarketplace();
    } catch {
      setError('Erreur lors de l’ajout de la catégorie.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Tableau de bord Administrateur</h1>
        <p className="text-xs text-stone-500">
          Supervision globale : utilisateurs, vérification des commerçants, publicités, commandes et modération
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          { label: 'Utilisateurs', value: data.stats.usersCount },
          { label: 'Boutiques', value: data.stats.shopsCount },
          { label: 'Produits', value: data.stats.productsCount },
          { label: 'Commandes', value: data.stats.ordersCount },
          { label: 'Volume global', value: formatMoney(data.stats.totalRevenue, currency) },
        ].map((kpi, idx) => (
          <div
            key={kpi.label}
            className={`p-4 rounded-xl bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 ${
              idx === 4 ? 'col-span-2 lg:col-span-1' : ''
            }`}
          >
            <p className="text-xs text-stone-500">{kpi.label}</p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 break-words">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shops Verification & Ads */}
        <section className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Store className="w-4 h-4 text-[#0F766E]" />
            <span>Commerçants, Vérification & Publicités</span>
          </h2>
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {data.shops.map((s) => (
              <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold">{s.name}</p>
                  <p className="text-stone-500">
                    {s.city} · {s.category} · {s.status}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateShop(s, { isVerified: !s.isVerified })}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded font-semibold ${
                      s.isVerified ? 'bg-teal-600 text-white' : 'border border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {s.isVerified ? 'Vérifié' : 'Vérifier'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateShop(s, { isSponsored: !s.isSponsored })}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded font-semibold ${
                      s.isSponsored ? 'bg-amber-600 text-white' : 'border border-stone-300 dark:border-stone-700'
                    }`}
                  >
                    {s.isSponsored ? 'Pub active' : 'Sponsoriser'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateShop(s, { status: s.status === 'active' ? 'suspended' : 'active' })}
                    className="min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded border border-red-300 text-red-600"
                  >
                    {s.status === 'active' ? 'Suspendre' : 'Réactiver'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Users & Fraud Suspension */}
        <section className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F766E]" />
            <span>Gestion des Utilisateurs</span>
          </h2>
          <div className="divide-y divide-stone-100 dark:divide-stone-800 max-h-72 overflow-y-auto">
            {data.users.map((u) => (
              <div key={u.uid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold truncate">
                    {u.firstName} {u.lastName} ({u.role})
                  </p>
                  <p className="text-stone-500 truncate">{u.email || u.phone}</p>
                </div>
                {u.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => toggleUserStatus(u)}
                    className={`px-2.5 py-1 rounded font-semibold inline-flex items-center gap-1 ${
                      u.status === 'active'
                        ? 'border border-red-300 text-red-600'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {u.status === 'active' ? <Ban className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
                    <span>{u.status === 'active' ? 'Suspendre' : 'Activer'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Reports */}
        <section className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold">Signalements ({data.reports.length})</h2>
          {data.reports.length === 0 ? (
            <p className="text-xs text-stone-500">Aucun signalement en attente.</p>
          ) : (
            <div className="space-y-3">
              {data.reports.map((rep) => (
                <div key={rep.id} className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{rep.targetName} ({rep.targetType})</span>
                    <span>{rep.status}</span>
                  </div>
                  <p className="text-stone-500">{rep.reason} — par {rep.reporterName}</p>
                  {rep.status === 'open' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => resolveReport(rep.id, 'resolved')}
                        className="px-2.5 py-1 rounded bg-[#0F766E] text-white font-semibold"
                      >
                        Traiter
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveReport(rep.id, 'dismissed')}
                        className="px-2.5 py-1 rounded border border-stone-300 text-stone-600"
                      >
                        Classer
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Categories */}
        <section className="bg-white dark:bg-[#141921] border border-stone-200 dark:border-stone-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold">Catégories de commerces ({data.categories.length})</h2>
          <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2">
            <input
              required
              value={newCatFr}
              onChange={(e) => setNewCatFr(e.target.value)}
              placeholder="Nouvelle catégorie..."
              className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-base sm:text-xs"
            />
            <button type="submit" className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">
              Ajouter
            </button>
          </form>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-500">
            {data.categories.map((c) => (
              <span key={c.id}>{c.labelFr} ·</span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
