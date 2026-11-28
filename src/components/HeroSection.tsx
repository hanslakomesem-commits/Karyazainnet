import React from 'react';
import { ArrowRight, BookOpen, FileText, GraduationCap } from 'lucide-react';
const shopImage = `${import.meta.env.BASE_URL}zain-shop-hero.webp`;

interface HeroSectionProps {
  onExploreModules: () => void;
  totalToolsCount?: number;
}

// Charitize's split carousel composition, adapted to ZAIN.NET's existing actions.
export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreModules, totalToolsCount = 12 }) => (
  <section className="charitize-hero zain-full-photo" aria-labelledby="zain-hero-title">
    <style>{`.charitize-shell .charitize-hero.zain-full-photo{position:relative;isolation:isolate;display:flex;align-items:center;min-height:480px;overflow:hidden;background:#102f28;padding:clamp(24px,5vw,65px);border-radius:10px;gap:0}.zain-full-photo .zain-hero-background{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 53%;z-index:-2}.zain-full-photo:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,28,23,.94) 0%,rgba(6,28,23,.79) 30%,rgba(6,28,23,.35) 55%,rgba(6,28,23,.03) 82%);z-index:-1;pointer-events:none}.zain-full-photo .charitize-hero-copy{position:relative;max-width:56%;min-width:0}.charitize-shell .zain-full-photo h1{font-family:Georgia,'Times New Roman',serif;font-size:clamp(44px,7vw,96px);line-height:1;letter-spacing:-.04em;color:#fff8e8;white-space:nowrap;text-shadow:0 3px 18px #0008}.charitize-shell .zain-full-photo h1 span{color:#e6c47d}.zain-full-photo .charitize-hero-caption{display:none}.zain-full-photo .charitize-primary-cta{background:#e6c47d;color:#102f28;border-color:#e6c47d}.zain-full-photo .charitize-hero-benefits{color:#fff}.zain-full-photo .charitize-eyebrow{color:#f0d395}.zain-full-photo .charitize-hero-copy p{color:#fff8e8;text-shadow:0 1px 4px #000}.zain-full-photo .charitize-secondary-cta{background:#102f2866;color:white}@media(max-width:780px){.charitize-shell .charitize-hero.zain-full-photo{min-height:510px;align-items:flex-end;padding:26px 20px}.zain-full-photo .zain-hero-background{object-position:65% center}.zain-full-photo:before{background:linear-gradient(0deg,rgba(6,28,23,.97),rgba(6,28,23,.83) 36%,rgba(6,28,23,.15) 75%,transparent)}.zain-full-photo .charitize-hero-copy{max-width:100%}.charitize-shell .zain-full-photo h1{font-size:clamp(40px,12vw,72px)}.zain-full-photo .charitize-hero-actions{margin:18px 0}.zain-full-photo .charitize-hero-benefits{gap:8px 12px}}.charitize-shell .zain-full-photo #zain-hero-title{display:inline-block;position:relative;font-family:Georgia,'Times New Roman',serif!important;font-weight:900!important;font-size:clamp(46px,8vw,108px)!important;line-height:1.12!important;letter-spacing:-.035em;color:#fff!important;background:rgba(6,28,23,.88);padding:.08em .15em .13em;border-radius:7px;text-shadow:0 2px 3px #000,0 4px 14px #0009;box-shadow:0 4px 20px #0003;max-width:100%;box-sizing:border-box}.charitize-shell .zain-full-photo #zain-hero-title span{color:#ffdb80!important;text-shadow:0 2px 3px #000,0 4px 14px #0009}@media(max-width:780px){.charitize-shell .zain-full-photo #zain-hero-title{font-size:clamp(32px,11vw,68px)!important}}`}</style>
    <img className="zain-hero-background" src={shopImage} alt="Ilustrasi toko dan admin ZAIN.NET" fetchPriority="high" width="1448" height="1086" />
    <div className="charitize-hero-copy">
      <span className="charitize-eyebrow"><BookOpen size={17} /> Academic &amp; Digital Services</span>
      <h1 id="zain-hero-title">ZAIN<span>.NET</span></h1>
      <p>Pusat layanan akademik &amp; percetakan digital.</p>
      <div className="charitize-hero-actions">
        <button type="button" onClick={onExploreModules} className="charitize-primary-cta">
          Jelajahi layanan <ArrowRight size={19} />
        </button>
        <a href="https://wa.me/6285231176597" target="_blank" rel="noopener noreferrer" className="charitize-secondary-cta">Hubungi ZAIN.NET</a>
      </div>
      <div className="charitize-hero-benefits">
        <span><BookOpen size={17} /> 12 menu layanan</span>
        <span><FileText size={17} /> {totalToolsCount} alat digital</span>
        <span><GraduationCap size={17} /> Untuk kebutuhan akademik</span>
      </div>
    </div>
  </section>
);
