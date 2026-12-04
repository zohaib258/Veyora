'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

interface Campaign {
  collection: string;
  title: string;
  description: string;
  image: string;
  alt: string;
  action: string;
  href: string;
}

export function CampaignSlider({ campaigns }: { campaigns: [Campaign, ...Campaign[]] }) {
  const [active, setActive] = useState(0);
  const [rotation, setRotation] = useState(true);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const total = campaigns.length;
  const campaign = campaigns[active] ?? campaigns[0];

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotionAllowed(!query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (total < 2 || !rotation || !motionAllowed || pointerInside || focusInside) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % total), 7000);
    return () => window.clearInterval(timer);
  }, [total, rotation, motionAllowed, pointerInside, focusInside]);

  function go(change: number) {
    setRotation(false);
    setActive((current) => (current + change + total) % total);
  }

  return (
    <section
      className="editorial-slider"
      aria-label="Featured Veyora collections"
      aria-roledescription="carousel"
      onMouseEnter={() => setPointerInside(true)}
      onMouseLeave={() => setPointerInside(false)}
      onFocus={() => setFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
      }}
    >
      <div key={campaign.href} className="editorial-slide">
        <div className="editorial-slide-copy">
          <p>{campaign.collection}</p>
          <h1>{campaign.title}</h1>
          <p>{campaign.description}</p>
          <Link className="store-button" href={campaign.href}>
            {campaign.action}
          </Link>
        </div>
        <div className="editorial-slide-image">
          <img
            src={campaign.image}
            alt={campaign.alt}
            fetchPriority={active === 0 ? 'high' : 'auto'}
          />
          <span className="editorial-shard-light" aria-hidden="true" />
        </div>
      </div>
      {total > 1 && (
        <div className="editorial-slider-controls">
          <button type="button" aria-label="Previous collection" onClick={() => go(-1)}>
            ←
          </button>
          <span role={rotation && motionAllowed ? undefined : 'status'}>
            {active + 1} / {total}
          </span>
          <button type="button" aria-label="Next collection" onClick={() => go(1)}>
            →
          </button>
          {motionAllowed && (
            <button type="button" onClick={() => setRotation((current) => !current)}>
              {rotation ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
