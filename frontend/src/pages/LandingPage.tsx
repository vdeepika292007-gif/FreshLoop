import React from 'react';
import { Link } from 'react-router-dom';
import {
  Leaf,
  ShieldCheck,
  Boxes,
  HandHeart,
  BrainCircuit,
  ArrowRight,
  Clock,
  HeartHandshake,
} from 'lucide-react';
import { Button } from '../components/ui/Button';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#FAF6EA] text-charcoal-900 flex flex-col">
      {/* Top Citrus-Gold Navigation Bar (Dineora-inspired) */}
      <header className="bg-[#F6EB4A] border-b border-amber-300/60 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#231113] flex items-center justify-center text-[#F6EB4A] shadow-xs">
              <Leaf className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-xl tracking-tight text-[#231113]">FreshLoop</span>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/ngo-signup" className="hidden sm:inline-block text-xs font-semibold text-[#231113] hover:underline px-2">
              For NGOs
            </Link>
            <Link to="/login">
              <Button variant="ghost" size="sm" className="text-[#231113] hover:bg-black/5">
                Sign In
              </Button>
            </Link>
            <Link to="/signup">
              <Button variant="primary" size="sm">
                Get Started
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="pt-12 pb-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full">
        <div className="bg-[#231113] text-white rounded-3xl p-8 sm:p-14 shadow-xl relative overflow-hidden">
          <div className="max-w-2xl space-y-5 relative z-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[#F6EB4A] text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Food Operations Intelligence &amp; Community Platform
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1]">
              Smarter Kitchen Stock. <br />
              <span className="text-[#D9F99D]">Zero Avoidable Waste.</span>
            </h1>

            <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-xl">
              Built for restaurants, hotels, and verified NGOs. Track batches, catch purchasing leaks, plan prep accurately, and coordinate live surplus food pickups in one connected platform.
            </p>

            {/* Floating Entry Bar */}
            <div className="mt-6 bg-white text-charcoal-900 rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2 px-2">
                <span className="px-3 py-1 rounded-full bg-[#F6EB4A] text-[#231113] text-xs font-bold">
                  Restaurants &amp; Hotels
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
                  Verified NGOs
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link to="/signup">
                  <Button variant="primary" size="md">
                    Restaurant Workspace <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                </Link>
                <Link to="/ngo-signup">
                  <Button variant="secondary" size="md">
                    <HeartHandshake className="w-4 h-4 mr-1" />
                    NGO Portal
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Two Core Pillars Showcase */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-7 rounded-3xl border border-gray-200/80 shadow-xs space-y-3">
            <span className="inline-block px-3 py-1 rounded-full bg-[#D9F99D] text-[#14532D] text-[11px] font-bold uppercase tracking-wider">
              Pillar 1
            </span>
            <h2 className="font-display text-2xl font-bold text-charcoal-900">Smart Stock &amp; Inventory</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Manage ingredients, FEFO batches, purchasing invoices, blind spot-counts, Leak Radar, and Today&apos;s 3 Moves with full INR &amp; multi-branch clarity.
            </p>
            <div className="pt-2 flex items-center gap-4 text-xs font-semibold text-forest-800">
              <span className="flex items-center gap-1.5"><Boxes className="w-4 h-4" /> Batch Ledger</span>
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> Date Queues</span>
              <span className="flex items-center gap-1.5"><BrainCircuit className="w-4 h-4" /> Leak Radar</span>
            </div>
          </div>

          <div className="bg-white p-7 rounded-3xl border border-gray-200/80 shadow-xs space-y-3">
            <span className="inline-block px-3 py-1 rounded-full bg-[#F6EB4A] text-[#231113] text-[11px] font-bold uppercase tracking-wider">
              Pillar 2
            </span>
            <h2 className="font-display text-2xl font-bold text-charcoal-900">Community Connect</h2>
            <p className="text-sm text-gray-600 leading-relaxed">
              Publish reviewed surplus food, notify nearby verified NGOs, track live pickup journeys with explicit location sharing, and record dual-confirmed handovers.
            </p>
            <div className="pt-2 flex items-center gap-4 text-xs font-semibold text-emerald-800">
              <span className="flex items-center gap-1.5"><HandHeart className="w-4 h-4" /> 11-Stage Tracker</span>
              <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Verified NGOs</span>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-white border-t border-gray-200/80 py-6 px-4 text-center text-xs text-gray-500">
        FreshLoop &bull; Responsible Food Operations Intelligence &amp; Community Redistribution
      </footer>
    </div>
  );
}
