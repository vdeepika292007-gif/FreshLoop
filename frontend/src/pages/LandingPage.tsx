import React from 'react';
import { Link } from 'react-router-dom';
import { 
  Leaf, 
  ShieldCheck, 
  Boxes, 
  BarChart3, 
  BrainCircuit, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  Scale
} from 'lucide-react';
import { Button } from '../components/ui/Button';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f8f9fa] text-charcoal-800 flex flex-col">
      {/* Top Navigation */}
      <header className="border-b border-gray-200 bg-white/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-forest-600 flex items-center justify-center text-white shadow-sm">
              <Leaf className="w-5 h-5 text-emerald-300" />
            </div>
            <span className="font-bold text-xl tracking-tight text-forest-900">FreshLoop</span>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm">Sign In</Button>
            </Link>
            <Link to="/signup">
              <Button variant="primary" size="sm">
                Get Started
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-16 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center flex-1">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-forest-50 border border-forest-200 text-forest-700 text-xs font-semibold uppercase tracking-wider mb-6">
          <ShieldCheck className="w-4 h-4 text-forest-600" />
          Responsible Food Operations Platform
        </div>

        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-charcoal-900 leading-tight">
          Smarter stock. <br className="hidden sm:inline" />
          <span className="text-forest-600">Less food waste.</span>
        </h1>

        <p className="mt-5 text-base sm:text-lg text-charcoal-600 max-w-2xl mx-auto leading-relaxed">
          The intelligent food-inventory and waste-intelligence platform for restaurants, supermarkets, hostels, and canteens. Track batches, log movements, review recorded dates, and receive advisory insights.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to="/signup" className="w-full sm:w-auto">
            <Button variant="primary" size="lg" className="w-full shadow-md">
              Start Free Workspace
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
          <Link to="/login" className="w-full sm:w-auto">
            <Button variant="outline" size="lg" className="w-full">
              Sign In to Existing Workspace
            </Button>
          </Link>
        </div>

        {/* Feature Grid */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-forest-50 text-forest-600 flex items-center justify-center mb-4">
              <Boxes className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-charcoal-900">Traceable Batch Ledger</h3>
            <p className="mt-1.5 text-xs text-charcoal-600 leading-relaxed">
              Every stock receive, usage, and adjustment is recorded with an immutable movement history. No silent stock overwrites.
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-charcoal-900">Recorded-Date Review</h3>
            <p className="mt-1.5 text-xs text-charcoal-600 leading-relaxed">
              Operator-entered use-by and best-before dates are shown exactly as recorded, with automated reminder queues tailored to your team.
            </p>
          </div>

          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-base text-charcoal-900">Advisory Waste Intelligence</h3>
            <p className="mt-1.5 text-xs text-charcoal-600 leading-relaxed">
              Descriptive analytics highlight recurring waste patterns and quantity anomalies, leaving all safety and disposal decisions to qualified operators.
            </p>
          </div>
        </div>

        {/* Food Safety Guarantee Card */}
        <div className="mt-14 p-6 rounded-xl bg-forest-900 text-white text-left flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
              <ShieldCheck className="w-5 h-5" />
              <span>Strict Operator Safeguards</span>
            </div>
            <p className="text-xs text-forest-200 max-w-xl leading-relaxed">
              FreshLoop never automatically predicts, alters, or recommends food safety or expiry dates. All date entries and kitchen actions require responsible human confirmation.
            </p>
          </div>
          <Link to="/signup">
            <Button variant="secondary" size="md" className="whitespace-nowrap">
              Explore FreshLoop
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-6 text-center text-xs text-charcoal-500">
        <p>© 2026 FreshLoop. Intelligent food-inventory and waste-intelligence platform.</p>
      </footer>
    </div>
  );
}
