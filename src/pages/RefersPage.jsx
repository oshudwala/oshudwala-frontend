import React, { useState, useEffect, useCallback } from 'react';
import {
  Gift,
  Copy,
  Check,
  Share2,
  Wallet,
  Users,
  Award,
  ArrowRight,
  QrCode,
  Download,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  Tag,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Button from '../components/common/Button';
import referralApi from '../services/api/referral.api';

export const RefersPage = () => {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [data, setData] = useState({
    referralCode: '',
    balance: 0,
    rupeeValue: 0,
    totalInvited: 0,
    totalEarnedCoins: 0,
    totalEarnedRupees: 0,
    referrals: [],
    appliedReferral: null,
    entries: [],
  });

  const [inputCode, setInputCode] = useState('');
  const [isApplying, setIsApplying] = useState(false);

  const fetchReferralData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await referralApi.getMyReferral();
      if (res) {
        setData({
          referralCode: res.referralCode || user?.referralCode || '',
          balance: Number(res.balance || 0),
          rupeeValue: Number(res.rupeeValue || (Number(res.balance || 0) / 100)),
          totalInvited: Array.isArray(res.referrals) ? res.referrals.length : 0,
          totalEarnedCoins: Number(res.totalEarnedCoins || 0),
          totalEarnedRupees: Number(res.totalEarnedRupees || 0),
          referrals: Array.isArray(res.referrals) ? res.referrals : [],
          appliedReferral: res.appliedReferral || null,
          entries: Array.isArray(res.entries) ? res.entries : [],
        });
      }
    } catch (err) {
      console.warn('Could not fetch referral details:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchReferralData();
  }, [fetchReferralData]);

  const referralCode = data.referralCode || user?.referralCode || '...';
  const referralLink = `${window.location.origin}/register?ref=${encodeURIComponent(referralCode)}`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(
    referralLink
  )}&color=075C40&bgcolor=FFFFFF`;

  const handleCopyCode = () => {
    if (!referralCode || referralCode === '...') return;
    navigator.clipboard.writeText(referralCode);
    setCopied(true);
    addToast('Referral code copied to clipboard!', 'success');
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyLink = () => {
    if (!referralCode || referralCode === '...') return;
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    addToast('Referral invite link copied to clipboard!', 'success');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const text = `Hey! Order genuine medicines and healthcare products on Oshud Wala. Use my referral code ${referralCode} to get 1,500 Oshud Coins (₹15) when you place your first order above ₹499!\n\nRegister here: ${referralLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleShareQr = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join Oshud Wala & Get 1,500 Oshud Coins',
          text: `Use my referral code ${referralCode} to get 1,500 Oshud Coins (₹15) when you place your first order above ₹499!`,
          url: referralLink,
        });
        addToast('Referral shared successfully!', 'success');
      } catch (err) {
        // User dismissed share dialog
      }
    } else {
      handleCopyLink();
    }
  };

  const handleApplyReferral = async (e) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (!clean) {
      addToast('Please enter a referral code.', 'warning');
      return;
    }
    if (clean.toUpperCase() === referralCode.toUpperCase()) {
      addToast('You cannot use your own referral code.', 'error');
      return;
    }

    setIsApplying(true);
    try {
      await referralApi.applyReferral(clean);
      addToast('Referral code applied successfully! You will receive 1,500 Oshud Coins when you place an order above ₹499.', 'success');
      setInputCode('');
      await fetchReferralData(true);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to apply referral code.';
      addToast(msg, 'error');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Top Banner / Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-forest-800 via-forest-900 to-[#092F25] text-white p-8 sm:p-12 shadow-floating">
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
              <Gift className="w-3.5 h-3.5" />
              Oshud Wala Rewards Program
            </span>
            <button
              onClick={() => fetchReferralData(true)}
              disabled={refreshing}
              className="p-1 rounded-full text-forest-300 hover:text-white transition-colors"
              title="Refresh referral details"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <h1 className="text-3xl sm:text-4xl font-heading font-extrabold tracking-tight">
            Refer Friends & Earn <br />
            <span className="text-emerald-300">2,500 Oshud Coins</span> on Every Invite
          </h1>
          <p className="text-xs sm:text-sm text-forest-200 leading-relaxed max-w-lg">
            Share your love for genuine medicines and reliable healthcare. When your referred friend places an order <strong className="text-white font-bold">greater than ₹499</strong>, they get <strong className="text-emerald-300 font-bold">1,500 Oshud Coins (₹15)</strong> and you get <strong className="text-emerald-300 font-bold">2,500 Oshud Coins (₹25)</strong> in your wallet!
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-emerald-200 font-semibold">
            <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              100 Oshud Coins = ₹1.00 INR
            </span>
            <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs">
              <AlertCircle className="w-3.5 h-3.5 text-emerald-300" />
              Minimum Order &gt; ₹499 for Referral Coins
            </span>
            <span className="inline-flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full backdrop-blur-xs">
              <Award className="w-3.5 h-3.5 text-emerald-300" />
              Order above ₹299 = 500 Oshud Coins Bonus
            </span>
          </div>
        </div>

        {/* Decorative Circle Motif */}
        <div className="absolute -right-16 -bottom-16 w-80 h-80 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
      </div>

      {/* Main Grid: Left = Code & Share, Right = Coins Wallet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Referral Code & QR Box */}
        <div className="lg:col-span-7 bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle space-y-6">
          <div>
            <h2 className="text-lg sm:text-xl font-heading font-bold text-forest-800">
              Your Unique Referral Code
            </h2>
            <p className="text-xs text-brandText-secondary mt-1">
              Give this code to friends or share your invite link. Your code is permanently linked to your profile in our database.
            </p>
          </div>

          {/* Code Box */}
          <div className="p-4 rounded-2xl bg-forest-50 border-2 border-dashed border-forest-300 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase font-bold text-forest-600 tracking-wider">
                REFERRAL CODE
              </p>
              <p className="text-2xl sm:text-3xl font-mono font-extrabold text-forest-900 tracking-wider">
                {loading ? '••••••••' : referralCode}
              </p>
            </div>

            <Button
              variant={copied ? 'secondary' : 'primary'}
              size="md"
              leftIcon={copied ? Check : Copy}
              onClick={handleCopyCode}
              disabled={loading}
              className="flex-shrink-0 font-bold"
            >
              {copied ? 'Copied' : 'Copy Code'}
            </Button>
          </div>

          {/* QR Code Sharing Box */}
          <div className="p-4 sm:p-5 rounded-2xl bg-forest-50/70 border border-forest-200/80 flex flex-col sm:flex-row items-center gap-5">
            {/* QR Image Container */}
            <div className="p-3 bg-white rounded-2xl border border-forest-200 shadow-xs flex flex-col items-center flex-shrink-0">
              <img
                src={qrCodeUrl}
                alt={`Referral QR Code for ${referralCode}`}
                className="w-32 h-32 sm:w-36 sm:h-36 object-contain rounded-lg"
              />
              <span className="text-[10px] font-bold text-forest-700 mt-2 uppercase tracking-wider flex items-center gap-1">
                <QrCode className="w-3 h-3 text-forest-600" />
                <span>Scan to Register</span>
              </span>
            </div>

            <div className="text-center sm:text-left space-y-2 flex-1">
              <h3 className="font-heading font-bold text-sm sm:text-base text-forest-800">
                Shareable Referral QR Code
              </h3>
              <p className="text-xs text-brandText-secondary leading-relaxed">
                Friends can scan this QR code directly with any smartphone camera to register with your referral code automatically applied!
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <a
                  href={qrCodeUrl}
                  download={`oshud-wala-referral-${referralCode}.png`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-forest-700 hover:bg-forest-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR</span>
                </a>
                <button
                  type="button"
                  onClick={handleShareQr}
                  className="px-3.5 py-2 rounded-xl bg-surface-pure hover:bg-forest-100 text-forest-800 font-bold text-xs border border-forest-200 flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <Share2 className="w-3.5 h-3.5 text-forest-600" />
                  <span>Share QR</span>
                </button>
              </div>
            </div>
          </div>

          {/* Social Share Buttons */}
          <div className="space-y-3 pt-1">
            <p className="text-xs font-semibold text-brandText-main">
              Share directly with friends:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="py-3 px-4 rounded-2xl bg-[#E8F8EE] hover:bg-[#D4F4DF] text-[#128C7E] font-bold text-xs flex items-center justify-center gap-2 border border-[#25D366]/30 transition-all shadow-xs"
              >
                <Share2 className="w-4 h-4 text-[#25D366]" />
                <span>Share on WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="py-3 px-4 rounded-2xl bg-surface-warm hover:bg-forest-50 text-forest-800 font-bold text-xs flex items-center justify-center gap-2 border border-brandBorder-subtle transition-all"
              >
                <Copy className="w-4 h-4 text-forest-600" />
                <span>{copiedLink ? 'Link Copied!' : 'Copy Invite Link'}</span>
              </button>
            </div>
          </div>

          {/* Have a Friend's Referral Code Section */}
          <div className="pt-2 border-t border-brandBorder-light">
            {data.appliedReferral ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-900">
                    Referral Code Applied!
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    You were referred by{' '}
                    <strong>
                      {data.appliedReferral.referrer?.fullName || 'a friend'} (
                      {data.appliedReferral.referrer?.referralCode})
                    </strong>
                    . Place an order <strong className="font-bold">greater than ₹499</strong> to credit <strong className="font-bold">1,500 Oshud Coins (₹15)</strong> to your wallet (and 2,500 coins to your friend)!
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplyReferral} className="space-y-2">
                <label className="text-xs font-bold text-forest-800 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-forest-600" />
                  Have a friend's referral code?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                    placeholder="e.g. OSHUD78AB12"
                    className="flex-1 px-3.5 py-2 rounded-xl text-xs font-mono font-bold uppercase border border-forest-200 focus:outline-hidden focus:ring-2 focus:ring-forest-500 bg-surface-warm"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isApplying || !inputCode.trim()}
                    className="font-bold"
                  >
                    {isApplying ? 'Applying...' : 'Apply Code'}
                  </Button>
                </div>
                <p className="text-[10px] text-brandText-secondary">
                  Enter your friend's code and place an order greater than ₹499 to unlock 1,500 Oshud Coins (₹15).
                </p>
              </form>
            )}
          </div>
        </div>

        {/* Right: Oshud Coins Wallet Summary */}
        <div className="lg:col-span-5 bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-forest-100 text-forest-700">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-heading font-bold text-forest-800">
                Oshud Coin Balance
              </h2>
              <p className="text-xs text-brandText-secondary">
                100 Oshud Coins = ₹1.00 INR
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-forest-800 text-white shadow-card space-y-2">
            <p className="text-xs text-forest-200">Available Oshud Coins</p>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                {loading ? '...' : data.balance.toLocaleString('en-IN')}
              </span>
              <span className="text-xs font-bold text-emerald-300 uppercase">
                Coins (₹{(data.balance / 100).toFixed(2)})
              </span>
            </div>
            <p className="text-[11px] text-forest-200 pt-1 leading-relaxed">
              Use your coins at checkout to get instant cash discounts on shop & medicine orders.
            </p>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
              <p className="text-brandText-secondary">Total Friends Invited</p>
              <p className="text-lg font-bold text-forest-800 mt-1">
                {loading ? '...' : data.totalInvited}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
              <p className="text-brandText-secondary">Total Coins Earned</p>
              <p className="text-lg font-bold text-forest-800 mt-1">
                {loading ? '...' : data.totalEarnedCoins.toLocaleString('en-IN')}
                <span className="text-[11px] text-emerald-600 block font-semibold">
                  (₹{(data.totalEarnedCoins / 100).toFixed(2)})
                </span>
              </p>
            </div>
          </div>

          {/* Order Bonus Highlight */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>Shop & Cart Order Bonus</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Every time you order above <strong className="font-bold">₹299</strong> using the Shop & Cart option, you automatically receive <strong className="font-bold">500 Oshud Coins (₹5)</strong> added directly to your wallet!
            </p>
          </div>
        </div>
      </div>

      {/* How Referrals Work (3 Steps) */}
      <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle space-y-6">
        <h3 className="font-heading font-bold text-lg text-forest-800 text-center">
          How Oshud Wala Referral Rewards Work
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-forest-600 text-white font-bold text-sm mx-auto flex items-center justify-center">
              1
            </div>
            <h4 className="font-heading font-bold text-sm text-forest-800">
              Share Your Referral Code or QR
            </h4>
            <p className="text-xs text-brandText-secondary leading-relaxed">
              Send your personal invite code or QR to friends and family across Kolkata & West Bengal.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-forest-600 text-white font-bold text-sm mx-auto flex items-center justify-center">
              2
            </div>
            <h4 className="font-heading font-bold text-sm text-forest-800">
              Friend Orders Above ₹499
            </h4>
            <p className="text-xs text-brandText-secondary leading-relaxed">
              Your friend signs up with your code and places an order <strong className="text-forest-800 font-bold">greater than ₹499</strong>. They receive <strong className="text-forest-800 font-bold">1,500 Oshud Coins (₹15)</strong>!
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-forest-600 text-white font-bold text-sm mx-auto flex items-center justify-center">
              3
            </div>
            <h4 className="font-heading font-bold text-sm text-forest-800">
              You Receive 2,500 Coins
            </h4>
            <p className="text-xs text-brandText-secondary leading-relaxed">
              Once their qualifying order (&gt; ₹499) is placed, <strong className="text-forest-800 font-bold">2,500 Oshud Coins (₹25)</strong> are credited to your wallet automatically!
            </p>
          </div>
        </div>
      </div>

      {/* Referral History Table */}
      <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading font-bold text-base text-forest-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-forest-600" />
            <span>Referral Activity History</span>
          </h3>
          <span className="text-xs text-brandText-secondary font-medium">
            {data.referrals.length} friend{data.referrals.length === 1 ? '' : 's'} referred
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-brandText-secondary">
            Loading your referral history...
          </div>
        ) : data.referrals.length === 0 ? (
          <div className="py-12 px-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
            <Users className="w-8 h-8 text-forest-400 mx-auto" />
            <p className="text-xs font-bold text-forest-800">No referrals yet</p>
            <p className="text-xs text-brandText-secondary max-w-sm mx-auto leading-relaxed">
              Share your exclusive referral code <strong className="font-mono text-forest-700">{referralCode}</strong> with friends. When they place an order <strong className="text-forest-800">greater than ₹499</strong>, you both earn bonus Oshud Coins!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-brandBorder-subtle text-brandText-secondary">
                  <th className="py-3 px-4 font-semibold">Friend Name</th>
                  <th className="py-3 px-4 font-semibold">Joined Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Coins Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brandBorder-light">
                {data.referrals.map((item) => {
                  const isRewarded = item.status === 'REWARDED';
                  const joinedDate = item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : 'Recent';

                  return (
                    <tr key={item.id} className="hover:bg-forest-50/40 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-forest-800">
                        {item.referredUser?.fullName || 'New Patient'}
                      </td>
                      <td className="py-3.5 px-4 text-brandText-secondary">{joinedDate}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            isRewarded
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isRewarded ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {isRewarded ? 'Rewarded (> ₹499 Order)' : 'Pending Order > ₹499'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold">
                        {isRewarded ? (
                          <span className="text-emerald-600">
                            +{Number(item.rewardCoins || 2500).toLocaleString('en-IN')} Coins{' '}
                            <span className="text-[10px] text-emerald-500">
                              (₹{(Number(item.rewardCoins || 2500) / 100).toFixed(0)})
                            </span>
                          </span>
                        ) : (
                          <span className="text-amber-600 text-[11px]">
                            Pending (+2,500 Coins)
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Oshud Coins Ledger / Recent Coin Transactions */}
      {data.entries && data.entries.length > 0 && (
        <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-base text-forest-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Oshud Coins Transaction Ledger</span>
            </h3>
            <span className="text-xs text-brandText-secondary">
              Showing recent transactions
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-brandBorder-subtle text-brandText-secondary">
                  <th className="py-3 px-4 font-semibold">Date & Time</th>
                  <th className="py-3 px-4 font-semibold">Activity</th>
                  <th className="py-3 px-4 font-semibold">Coins</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brandBorder-light">
                {data.entries.slice(0, 10).map((entry) => {
                  const isCredit = entry.amount > 0;
                  const dateStr = entry.createdAt
                    ? new Date(entry.createdAt).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Recent';

                  let label = 'Coin Transaction';
                  if (entry.type === 'REFERRAL_REWARD') {
                    label = Number(entry.amount) <= 2000 ? 'Welcome Referral Bonus' : 'Friend Referral Reward';
                  } else if (entry.type === 'ADJUSTMENT' && entry.referenceType === 'ORDER_BONUS_ABOVE_299') {
                    label = 'Order Above ₹299 Bonus';
                  } else if (entry.type === 'REDEEMED') {
                    label = 'Redeemed at Order Checkout';
                  }

                  return (
                    <tr key={entry.id} className="hover:bg-forest-50/40 transition-colors">
                      <td className="py-3.5 px-4 text-brandText-secondary">{dateStr}</td>
                      <td className="py-3.5 px-4 font-bold text-forest-800">{label}</td>
                      <td
                        className={`py-3.5 px-4 font-bold ${
                          isCredit ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isCredit ? `+${entry.amount}` : entry.amount} Coins{' '}
                        <span className="text-[10px] opacity-80">
                          (₹{(Math.abs(entry.amount) / 100).toFixed(2)})
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-forest-800">
                        {entry.balanceAfter.toLocaleString('en-IN')} Coins
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default RefersPage;
