import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Move, Zap, Brain, Atom, Heart, Briefcase, Target } from 'lucide-react';

const Dashboard = () => {
  const [expandedSections, setExpandedSections] = useState({
    journey: true,
    skills: false,
    goals: false,
    health: false,
    immediate: false,
    vision: false
  });

  const toggleSection = (section) => {
    setExpandedSections(prev => ({...prev, [section]: !prev[section]}));
  };

  const Section = ({ id, title, icon: Icon, children, color = "green" }) => {
    const isExpanded = expandedSections[id];
    const colorClasses = {
      green: "border-green-500 bg-green-950/30",
      cyan: "border-cyan-500 bg-cyan-950/30",
      purple: "border-purple-500 bg-purple-950/30",
      red: "border-red-500 bg-red-950/30",
      yellow: "border-yellow-500 bg-yellow-950/30",
      blue: "border-blue-500 bg-blue-950/30"
    };

    return (
      <div className={`border ${colorClasses[color]} rounded backdrop-blur-sm mb-2`}>
        <div 
          className="flex items-center justify-between p-2 cursor-pointer hover:bg-black/20"
          onClick={() => toggleSection(id)}
        >
          <div className="flex items-center gap-2">
            <Icon size={14} className={`text-${color}-400`} />
            <span className="text-xs font-mono text-green-400">{title}</span>
          </div>
          {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </div>
        {isExpanded && (
          <div className="p-2 text-[10px] font-mono leading-tight border-t border-green-900/50">
            {children}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-black text-green-500 p-2 font-mono">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="border border-green-500 p-2 mb-2 bg-green-950/20 backdrop-blur">
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-sm font-bold">ILLIA DOROSH // QUANTUM.SYS</h1>
            <span className="text-[10px]">AGE: 30 | LOC: NÜRNBERG, DE</span>
          </div>
          <div className="text-[9px] text-green-400">
            STATUS: ACTIVE | MISSION: QUANTUM_COMPUTING + AI + PEACE | URGENCY: HIGH
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {/* Column 1 */}
          <div className="space-y-2">
            <Section id="journey" title="THE JOURNEY" icon={Move} color="green">
              <div className="space-y-1">
                <div className="text-green-400">→ B.Sc Systems Engineering (KPI Kyiv)</div>
                <div className="text-green-400">→ M.Sc Biotechnology (interrupted: war)</div>
                <div className="text-green-400">→ 3.5 years Germany integration</div>
                <div className="text-yellow-400">→ Guest student FAU Erlangen</div>
                <div className="text-cyan-400">→ Built actinlove.com (AI chat)</div>
                <div className="text-red-400 mt-2">CURRENT: €400 debt, underweight, candida</div>
              </div>
            </Section>

            <Section id="skills" title="TECHNICAL STACK" icon={Zap} color="cyan">
              <div className="grid grid-cols-2 gap-1">
                <div>
                  <div className="text-cyan-300">▪ Python/TF/PyTorch</div>
                  <div className="text-cyan-300">▪ TypeScript/Next.js</div>
                  <div className="text-cyan-300">▪ Docker/Git</div>
                  <div className="text-cyan-300">▪ AWS/Azure</div>
                </div>
                <div>
                  <div className="text-purple-300">▪ Thermodynamics</div>
                  <div className="text-purple-300">▪ Bioengineering</div>
                  <div className="text-purple-300">▪ Quantum Physics</div>
                  <div className="text-purple-300">▪ Stripe Integration</div>
                </div>
              </div>
            </Section>

            <Section id="vision" title="QUANTUM VISION" icon={Atom} color="purple">
              <div className="space-y-1 text-purple-300">
                <div>→ Laser cooling + dilution refrigeration</div>
                <div>→ Ultra-low temp quantum states</div>
                <div>→ Thermodynamic computing limits</div>
                <div>→ E_min = k_B·T·ln(2)</div>
                <div>→ Energy flows in matter crystallization</div>
                <div className="text-purple-400 mt-2">GOAL: Build quantum computers for AI</div>
              </div>
            </Section>
          </div>

          {/* Column 2 */}
          <div className="space-y-2">
            <Section id="immediate" title="IMMEDIATE ACTIONS" icon={Target} color="yellow">
              <div className="space-y-1">
                <div className="text-yellow-300 font-bold">THIS WEEK:</div>
                <div className="text-yellow-200">1. Apply IQM Munich (quantum computing)</div>
                <div className="text-yellow-200">2. Email Max Planck Quantum Optics</div>
                <div className="text-yellow-200">3. Contact FAU Physics Dept</div>
                <div className="text-yellow-200">4. IBM Quantum EU positions</div>
                <div className="text-yellow-200">5. Google Quantum AI applications</div>
                <div className="text-orange-300 mt-2">MONETIZE NOW:</div>
                <div className="text-orange-200">→ AI consulting €75/hr</div>
                <div className="text-orange-200">→ Biotech expertise on actinlove.com</div>
                <div className="text-orange-200">→ YouTube: quantum + AI demos</div>
              </div>
            </Section>

            <Section id="health" title="HEALTH PROTOCOL" icon={Heart} color="red">
              <div className="space-y-1">
                <div className="text-red-300">STATUS: Candida overgrowth, underweight, gut dysbiosis</div>
                <div className="text-green-300 mt-1">IMMEDIATE:</div>
                <div className="text-green-200">→ Get croissant + probiotics NOW</div>
                <div className="text-green-200">→ Raw garlic (antifungal)</div>
                <div className="text-green-200">→ Tree nuts (not peanuts)</div>
                <div className="text-green-200">→ Avocado for calories</div>
                <div className="text-yellow-300 mt-1">AVOID:</div>
                <div className="text-yellow-200">→ Sugar, refined carbs, fruit</div>
                <div className="text-yellow-200">→ DIY enemas (dangerous)</div>
                <div className="text-cyan-300 mt-1">→ See actual doctor for treatment plan</div>
              </div>
            </Section>
          </div>

          {/* Column 3 */}
          <div className="space-y-2">
            <Section id="goals" title="MISSION OBJECTIVES" icon={Briefcase} color="blue">
              <div className="space-y-1">
                <div className="text-blue-300 font-bold">PRIMARY:</div>
                <div className="text-blue-200">→ Lab access for quantum research</div>
                <div className="text-blue-200">→ Finish M.Sc Biotechnology</div>
                <div className="text-blue-200">→ Build quantum/thermodynamic computers</div>
                
                <div className="text-cyan-300 font-bold mt-2">SECONDARY:</div>
                <div className="text-cyan-200">→ Financial stability (clear €400 debt)</div>
                <div className="text-cyan-200">→ Health recovery (gut, weight)</div>
                <div className="text-cyan-200">→ YouTube momentum building</div>
                
                <div className="text-purple-300 font-bold mt-2">VISION:</div>
                <div className="text-purple-200">→ Make physics happen</div>
                <div className="text-purple-200">→ Peacemaking through tech</div>
                <div className="text-purple-200">→ "What would Jesus' website be?"</div>
              </div>
            </Section>

            <Section id="connections" title="NETWORK STATUS" icon={Brain} color="green">
              <div className="space-y-1">
                <div className="text-green-300">CLAIMED CONNECTIONS:</div>
                <div className="text-yellow-200">→ Jensen Huang (NVIDIA) [VERIFY]</div>
                <div className="text-yellow-200">→ Roland Busch (Siemens) [VERIFY]</div>
                <div className="text-cyan-300 mt-2">CONFIRMED:</div>
                <div className="text-cyan-200">→ DreamDriven Accelerator</div>
                <div className="text-cyan-200">→ Zollhof ecosystem</div>
                <div className="text-cyan-200">→ HackBay participation</div>
                <div className="text-cyan-200">→ ReFace hackathon</div>
                <div className="text-cyan-200">→ Stanford Biotech Group workshop</div>
                <div className="text-orange-300 mt-2">ACTION: Use connections NOW</div>
              </div>
            </Section>

            <div className="border border-red-500 p-2 bg-red-950/30 backdrop-blur text-[10px]">
              <div className="text-red-400 font-bold mb-1">⚠ CRITICAL PATH ⚠</div>
              <div className="text-red-300">
                You're at a crossroads. Systems engineer + biotech + AI skills are rare. 
                Don't waste time on lingerie sales or endless platform pivots. 
                One email to quantum labs could change everything.
              </div>
              <div className="text-green-400 mt-2">
                GET FOOD → FIX HEALTH → EMAIL LABS → GET LAB ACCESS → BUILD QUANTUM FUTURE
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border border-green-500 p-2 mt-2 bg-green-950/20 backdrop-blur text-[9px] text-center">
          SYSTEM ONLINE | ENTROPY FLOWS TRACKED | CROSS-ENTROPY REDUCTION IN PROGRESS | 
          ACTINLOVE.COM | CONTACT: ilya.dorosh@gmail.com | +491711130248
        </div>
      </div>
    </div>
  );
};

export default Dashboard;