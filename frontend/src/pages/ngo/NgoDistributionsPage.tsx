import React, { useState, useEffect } from 'react';
import { Share2, Plus } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Alert } from '../../components/ui/Alert';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';

export default function NgoDistributionsPage() {
  const { activeOrg } = useAuth();
  const tz = activeOrg?.timezone || 'Asia/Kolkata';
  const [collections, setCollections] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [requestId, setRequestId] = useState('');
  const [quantityDistributed, setQuantityDistributed] = useState('');
  const [distributionMethod, setDistributionMethod] = useState('Community Dining Hall');
  const [beneficiaryCount, setBeneficiaryCount] = useState('');
  const [notes, setNotes] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [rRes, dRes] = await Promise.all([
        api.get<{ data: any[] }>('/v1/community/ngo/requests'),
        api.get<{ data: any[] }>('/v1/community/ngo/distributions'),
      ]);
      const completed = (rRes.data || []).filter((r) => ['collected', 'partially_collected'].includes(r.status));
      setCollections(completed);
      if (completed.length > 0 && !requestId) {
        setRequestId(completed[0].id);
        setQuantityDistributed(String(completed[0].collectedQuantity || completed[0].approvedQuantity || ''));
      }
      setRecords(dRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load distribution records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/v1/community/ngo/distributions', {
        requestId,
        quantityDistributed: Number(quantityDistributed),
        distributionMethod,
        beneficiaryCount: beneficiaryCount ? Number(beneficiaryCount) : undefined,
        notes,
      });
      setBeneficiaryCount('');
      setNotes('');
      setSuccess('Distribution record saved.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to record distribution');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Distribution Records</h1>
        <p className="text-xs text-gray-500 mt-0.5">Log how collected food was distributed. Beneficiary counts are optional.</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {collections.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Record Completed Distribution</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <Select
                label="Collection"
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                options={collections.map((c) => ({ value: c.id, label: `${c.foodName} (${c.collectedQuantity ?? c.approvedQuantity} ${c.unit})` }))}
              />
              <Input label="Qty Distributed" type="number" step="any" required value={quantityDistributed} onChange={(e) => setQuantityDistributed(e.target.value)} />
              <Input label="Method" required value={distributionMethod} onChange={(e) => setDistributionMethod(e.target.value)} />
              <Input label="Beneficiaries (Opt)" type="number" value={beneficiaryCount} onChange={(e) => setBeneficiaryCount(e.target.value)} />
              <Button type="submit" size="sm"><Plus className="w-4 h-4 mr-1" /> Save</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="h-36 bg-white border border-gray-200 rounded-xl animate-pulse" />
      ) : records.length === 0 ? (
        <EmptyState icon={Share2} title="No distribution records yet" description="After collecting surplus food, log your distribution activity here." />
      ) : (
        <div className="space-y-2.5">
          {records.map((rec) => (
            <Card key={rec.id}>
              <CardContent className="p-4 flex justify-between items-center text-xs">
                <div>
                  <span className="font-bold text-charcoal-900">{rec.foodName}</span> ({rec.quantityDistributed} {rec.unit}) &bull; {rec.distributionMethod}
                  {rec.beneficiaryCount ? ` • ${rec.beneficiaryCount} beneficiaries` : ''}
                </div>
                <span className="text-gray-400">{formatDateTime(rec.distributedAt, tz)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
