"use client";
import Link from "next/link";
import Image from "next/image";
import {uiCopy} from "./ui-copy";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  CarFront,
  ChevronRight,
  CircleHelp,
  Fuel,
  Gauge,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { vehicleAlt, type Vehicle } from "@/lib/site-data";
import { estimate, money } from "@/lib/rental";
import { useVehicleAvailability } from "@/lib/use-vehicle-availability";
import { useSite } from "./site-provider";
import { carLabels, ContactCta, Faq, SearchForm, VehicleCard } from "./shared";
import type { TranslationKey } from "@/lib/i18n";

const categoryKeys: Record<string, TranslationKey> = {
  Citadine: "city",
  Berline: "sedan",
  SUV: "suv",
  Premium: "premium",
  Utilitaire: "utility",
};
export function HomePage() {
  const { t, locale, vehicles, content } = useSite();
  const { agency, reviews } = content;
  const categories = [...new Set(vehicles.map((vehicle) => vehicle.category))];
  return (
    <>
      <section className="hero">
        <div className="hero-glow" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="hero-kicker">
              <span /> {t("heroEyebrow")}
            </p>
            <h1>{t("heroTitle")}</h1>
            <p className="hero-subtitle">{t("heroText")}</p>
            <div className="hero-actions">
              <Link className="btn btn-red btn-large" href="/vehicules">
                {t("discover")} <ArrowRight size={18} />
              </Link>
              <a
                className="btn btn-outline-light btn-large"
                href={`https://wa.me/${agency.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} />
                {t("whatsapp")}
              </a>
            </div>
            <div className="hero-proof">
              <span>
                <ShieldCheck size={18} />
                {t("availability")}
              </span>
              <span>
                <MapPin size={18} /> {agency.city}
              </span>
            </div>
          </div>
          <div className="hero-car-stage">
            <Image src="/fleet/touareg.jpeg" alt={locale==='ar'?'فولكس فاغن طوارق':locale==='en'?'Volkswagen Touareg':'Volkswagen Touareg'} width={1018} height={421} sizes="(max-width:768px) 90vw, 42vw" priority />
            <div className="hero-car-caption"><span aria-hidden="true"/><span>BTM DRIVE · {agency.city}</span></div>
          </div>
        </div>
      </section>
      <div className="container hero-search">
        <SearchForm />
      </div>
      <div className="container trust-strip">
        <div><ShieldCheck aria-hidden="true"/><span>{uiCopy[locale].trustRequest}</span></div>
        <div><BadgeCheck aria-hidden="true"/><span>{uiCopy[locale].trustExcess}</span></div>
        <div><MapPin aria-hidden="true"/><span>{uiCopy[locale].trustAirport}</span></div>
        <div><MessageCircle aria-hidden="true"/><span>{uiCopy[locale].trustSupport}</span></div>
      </div>
      <section className="section">
        <div className="container">
          <div className="section-heading split">
            <div>
              <span className="eyebrow">{t("featured")}</span>
              <h2>{t("featuredTitle")}</h2>
              <p>{t("featuredText")}</p>
            </div>
            <Link className="text-link" href="/vehicules">
              {t("allVehicles")} <ArrowRight size={18} />
            </Link>
          </div>
          <div className="cards-grid">
            {vehicles.slice(0, 3).map((v) => (
              <VehicleCard key={v.slug} vehicle={v} />
            ))}
          </div>
          <p className="section-footnote">
            {t("demoRates")} {t("availability")}
          </p>
        </div>
      </section>
      <section className="section section-dark">
        <div className="container">
          <div className="section-heading">
            <span className="eyebrow">{t("categories")}</span>
            <h2>{t("categoriesTitle")}</h2>
          </div>
          <div className="category-grid">
            {categories.map((category, i) => (
              <Link
                href={`/vehicules?category=${encodeURIComponent(category)}`}
                className="category-card"
                key={category}
              >
                <span className="category-number">0{i + 1}</span>
                <div className="category-art" aria-hidden="true"><Image src={vehicles.find(v=>v.category===category)?.image||'/icon.svg'} alt="" width={400} height={230} sizes="(max-width:600px) 44vw, 20vw" unoptimized={vehicles.find(v=>v.category===category)?.image.startsWith('http')}/></div>
                <CarFront size={24} />
                <h3>{categoryKeys[category] ? t(categoryKeys[category]) : category}</h3>
                <ArrowRight size={20} />
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container benefits-layout">
          <div>
            <span className="eyebrow">{t("benefits")}</span>
            <h2>{t("benefitsTitle")}</h2>
            <p className="muted">{t("aboutIntro")}</p>
            <Link className="text-link" href="/a-propos">
              {t("about")} <ArrowRight size={18} />
            </Link>
          </div>
          <div className="benefits-grid">
            {[
              [Phone, "benefit1", "benefit1Text"],
              [BadgeCheck, "benefit2", "benefit2Text"],
              [MapPin, "benefit3", "benefit3Text"],
            ].map(([Icon, title, body]) => (
              <div className="benefit" key={title as string}>
                <span className="icon-box">
                  <Icon size={24} />
                </span>
                <h3>{t(title as TranslationKey)}</h3>
                <p>{t(body as TranslationKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section section-soft">
        <div className="container">
          <div className="section-heading centered">
            <span className="eyebrow">{t("steps")}</span>
            <h2>{t("stepsTitle")}</h2>
          </div>
          <div className="steps-grid">
            {[1, 2, 3].map((n) => (
              <div className="step-card" key={n}>
                <span className="step-number">0{n}</span>
                <h3>{t(`step${n}` as TranslationKey)}</h3>
                <p>{t(`step${n}Text` as TranslationKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section services-teaser">
        <div className="container split-content">
          <div>
            <span className="eyebrow">{t("services")}</span>
            <h2>{t("servicesTitle")}</h2>
            <p>{t("servicesIntro")}</p>
            <Link className="btn btn-dark" href="/services">
              {t("services")} <ArrowRight size={18} />
            </Link>
          </div>
          <div className="teaser-stack">
            <span>
              <CalendarDays /> {t("service1")}
            </span>
            <span>
              <MapPin /> {t("service2")}
            </span>
            <span>
              <CarFront /> {t("service3")}
            </span>
          </div>
        </div>
      </section>
      {reviews.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-heading">
              <span className="eyebrow">{t("reviews")}</span>
              <h2>{t("reviews")}</h2>
            </div>
            <div className="review-grid">
              {reviews.map((r, i) => (
                <blockquote key={i}>
                  “{r.quote[locale]}”<cite>{r.name}</cite>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}
      <Faq />
      <ContactCta />
    </>
  );
}

type Filters = {
  category: string;
  budget: string;
  transmission: string;
  fuel: string;
  seats: string;
  query: string;
  sort: string;
};
const emptyFilters: Filters = {
  category: "",
  budget: "",
  transmission: "",
  fuel: "",
  seats: "",
  query: "",
  sort: "asc",
};
export function CataloguePage({
  initialCategory = "",
}: {
  initialCategory?: string;
}) {
  const { t, trip, vehicles } = useSite();
  const categories = [...new Set(vehicles.map((vehicle) => vehicle.category))];
  const availability = useVehicleAvailability(trip.start, trip.end);
  const [filters, setFilters] = useState<Filters>({
    ...emptyFilters,
    category: initialCategory,
  });
  const [open, setOpen] = useState(false);
  useEffect(()=>{
    if(!open||!window.matchMedia('(max-width:800px)').matches)return
    const panel=document.getElementById('catalogue-filters')
    const previous=document.activeElement as HTMLElement|null
    const previousOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    panel?.querySelector<HTMLButtonElement>('button')?.focus()
    function trap(event:KeyboardEvent){
      if(event.key==='Escape'){setOpen(false);return}
      if(event.key!=='Tab'||!panel)return
      const controls=[...panel.querySelectorAll<HTMLElement>('button,select,input,a[href]')].filter(node=>!node.hasAttribute('disabled'))
      const first=controls[0],last=controls.at(-1)
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
    }
    document.addEventListener('keydown',trap)
    return()=>{document.removeEventListener('keydown',trap);document.body.style.overflow=previousOverflow;previous?.focus()}
  },[open])

  const filtered = useMemo(
    () =>
      vehicles
        .filter(
          (v) =>
            (!availability || availability[v.slug] !== false) &&
            (!filters.category || v.category === filters.category) &&
            (!filters.budget || v.price <= Number(filters.budget)) &&
            (!filters.transmission ||
              v.transmission === filters.transmission) &&
            (!filters.fuel || v.fuel === filters.fuel) &&
            (!filters.seats || v.seats >= Number(filters.seats)) &&
            (!filters.query ||
              `${v.brand} ${v.model}`
                .toLowerCase()
                .includes(filters.query.toLowerCase())),
        )
        .sort((a, b) =>
          filters.sort === "desc" ? b.price - a.price : a.price - b.price,
        ),
    [filters, availability, vehicles],
  );
  const update = (key: keyof Filters, value: string) =>
    setFilters((p) => ({ ...p, [key]: value }));
  return (
    <>
      <PageIntro
        eyebrow={t("vehicles")}
        title={t("catalogueTitle")}
        text={t("catalogueIntro")}
      />
      <div className="container catalogue-layout">
        <aside
          className={`filter-panel ${open ? "open" : ""}`}
          id="catalogue-filters"
          onKeyDown={event=>{if(event.key==='Escape')setOpen(false)}}
        >
          <div className="filter-head">
            <h2>
              <SlidersHorizontal size={18} />
              {t("filters")}
            </h2>
            <button
              type="button"
              className="icon-button mobile-only"
              aria-label={t("filterClose")}
              onClick={() => setOpen(false)}
            >
              <X />
            </button>
          </div>
          <label>
            {t("category")}
            <select
              value={filters.category}
              onChange={(e) => update("category", e.target.value)}
            >
              <option value="">{t("all")}</option>
              {categories.map((c) => (
                <option value={c} key={c}>
                  {categoryKeys[c] ? t(categoryKeys[c]) : c}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("budget")}
            <select
              value={filters.budget}
              onChange={(e) => update("budget", e.target.value)}
            >
              <option value="">{t("all")}</option>
              {[350, 500, 700, 1000].map((n) => (
                <option value={n} key={n}>
                  {money(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("transmission")}
            <select
              value={filters.transmission}
              onChange={(e) => update("transmission", e.target.value)}
            >
              <option value="">{t("all")}</option>
              <option value="Manuelle">{t("manual")}</option>
              <option value="Automatique">{t("automatic")}</option>
            </select>
          </label>
          <label>
            {t("fuel")}
            <select
              value={filters.fuel}
              onChange={(e) => update("fuel", e.target.value)}
            >
              <option value="">{t("all")}</option>
              <option value="Essence">{t("petrol")}</option>
              <option value="Diesel">{t("diesel")}</option>
              <option value="Hybride">{t("hybrid")}</option>
            </select>
          </label>
          <label>
            {t("seats")}
            <select
              value={filters.seats}
              onChange={(e) => update("seats", e.target.value)}
            >
              <option value="">{t("all")}</option>
              {[2, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}+
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn btn-ghost full-width"
            type="button"
            onClick={() => setFilters(emptyFilters)}
          >
            {t("reset")}
          </button>
        </aside>
        {open&&<button className="catalogue-backdrop" type="button" aria-label={t('filterClose')} onClick={()=>setOpen(false)}/>}
        <div className="catalogue-main">
          <h2 className="sr-only">{t('vehicles')}</h2>
          <div className="catalogue-toolbar">
            <button
              className="btn btn-dark mobile-only"
              type="button"
              aria-expanded={open}
              aria-controls="catalogue-filters"
              onClick={() => setOpen(!open)}
            >
              <SlidersHorizontal size={18} />
              {t("filterOpen")}
            </button>
            <label className="toolbar-search">
              <span className="sr-only">{t("searchModel")}</span>
              <input
                value={filters.query}
                onChange={(e) => update("query", e.target.value)}
                placeholder={t("searchPlaceholder")}
              />
            </label>
            <label className="toolbar-sort">
              <span>{t("sort")}</span>
              <select
                value={filters.sort}
                onChange={(e) => update("sort", e.target.value)}
              >
                <option value="asc">{t("sortAsc")}</option>
                <option value="desc">{t("sortDesc")}</option>
              </select>
            </label>
          </div>
          <div className="result-count">
            <strong>{filtered.length}</strong> {t("results")}{" "}
            <span>{t("demoRates")}</span>
          </div>
          {filtered.length ? (
            <div className="cards-grid catalogue-cards">
              {filtered.map((v) => (
                <VehicleCard vehicle={v} key={v.slug} />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <CircleHelp size={34} />
              <h2>{t("noResults")}</h2>
              <button
                className="btn btn-red"
                onClick={() => setFilters(emptyFilters)}
              >
                {t("reset")}
              </button>
            </div>
          )}
        </div>
      </div>
      <ContactCta />
    </>
  );
}

export function PageIntro({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <section className="page-intro">
      <div className="container">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </section>
  );
}

export function VehicleDetailPage({ vehicle }: { vehicle: Vehicle }) {
  const { locale, t, trip, vehicles, content } = useSite();
  const { agency, rentalOptions } = content;
  const availability = useVehicleAvailability(trip.start, trip.end);
  const unavailable = availability?.[vehicle.slug] === false;
  const [imageIndex, setImageIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const galleryTouch = useRef<number|null>(null);
  const gallerySwiped = useRef(false);
  const calc = estimate(vehicle, trip, [], content);
  const labels = carLabels(vehicle, t);
  const similar = vehicles
    .filter((v) => v.slug !== vehicle.slug && v.category === vehicle.category)
    .slice(0, 3);
  return (
    <>
      <div className="container detail-breadcrumb">
        <Link href="/vehicules">{t("vehicles")}</Link>
        <ChevronRight size={15} />
        <span>
          {vehicle.brand} {vehicle.model}
        </span>
      </div>
      <div className="container detail-grid">
        <div>
          <div className="detail-main-photo">
            <button
              type="button"
              onClick={() => {if(gallerySwiped.current){gallerySwiped.current=false;return}dialog.current?.showModal()}}
              aria-label={t("enlarge")}
              onTouchStart={event=>{gallerySwiped.current=false;galleryTouch.current=event.changedTouches[0]?.clientX??null}}
              onTouchEnd={event=>{const start=galleryTouch.current,end=event.changedTouches[0]?.clientX;galleryTouch.current=null;if(start!==null&&end!==undefined&&Math.abs(end-start)>45&&vehicle.gallery.length>1){gallerySwiped.current=true;setImageIndex(index=>(index+(end<start?1:-1)*(locale==='ar'?-1:1)+vehicle.gallery.length)%vehicle.gallery.length)}}}
            >
              <Image
                src={vehicle.gallery[imageIndex]||vehicle.image||'/icon.svg'}
                alt={vehicleAlt(vehicle, locale)}
                width={1100} height={690} priority
                sizes="(max-width:800px) 92vw, 60vw"
                unoptimized={(vehicle.gallery[imageIndex]||vehicle.image||'').startsWith('http')}
              />
              <span>{t("enlarge")}</span>
            </button>
          </div>
          <div className="gallery-thumbs" aria-label={t("gallery")}>
            {vehicle.gallery.map((src, i) => (
              <button
                key={src}
                type="button"
                className={i === imageIndex ? "active" : ""}
                aria-pressed={i===imageIndex}
                onClick={() => setImageIndex(i)}
                aria-label={`${t("gallery")} ${i + 1}`}
              >
                <Image src={src} alt="" width={140} height={95} sizes="100px" unoptimized={src.startsWith('http')}/>
              </button>
            ))}
          </div>
          <p className="micro muted">{agency.photosNote[locale]}</p>
          <section className="detail-section">
            <span className="eyebrow">{labels.category}</span>
            <h1>
              {vehicle.brand} <em>{vehicle.model}</em>
            </h1>
            <p className="lead">{vehicle.description[locale]}</p>
            <div className="spec-grid">
              <Spec
                icon={<Gauge />}
                label={t("transmission")}
                value={labels.transmission}
              />
              <Spec icon={<Fuel />} label={t("fuel")} value={labels.fuel} />
              <Spec
                icon={<Users />}
                label={t("seatCount")}
                value={`${vehicle.seats}`}
              />
              <Spec
                icon={<CarFront />}
                label={t("doors")}
                value={`${vehicle.doors}`}
              />
              <Spec
                icon={<BriefcaseBusiness />}
                label={t("bags")}
                value={`${vehicle.luggage}`}
              />
              <Spec icon={<ShieldCheck />} label={t("air")} value={t("yes")} />
            </div>
          </section>
          <section className="detail-section">
            <h2>{t("conditions")}</h2>
            <div className="detail-facts">
              <div>
                <strong>{t("mileage")}</strong>
                <span>
                  {vehicle.includedKm} km / {t("perDay").replace("DH/", "")}
                </span>
              </div>
              <div>
                <strong>{t("extraKm")}</strong>
                <span>{money(vehicle.extraKm)}</span>
              </div>
              <div>
                <strong>{t("insurance")}</strong>
                <span>{t("insuranceText")}</span>
              </div>
              <div>
                <strong>{t("specialTerms")}</strong>
                <span>{vehicle.conditions[locale]}</span>
              </div>
            </div>
          </section>
          <section className="detail-section">
            <h2>{t("options")}</h2>
            <div className="option-pills">
              {rentalOptions.map((o) => (
                <span key={o.id}>
                  {o.name[locale]} · {money(o.price)}{" "}
                  {o.unit === "day" ? t("optionPerDay") : t("optionPerBooking")}
                </span>
              ))}
            </div>
          </section>
        </div>
        <aside className="detail-side">
          <div className="price-box">
            <span className="eyebrow">{t("from")}</span>
            <div className="big-price">
              {money(vehicle.price)}{" "}
              <small>/ {t("perDay").replace("DH/", "")}</small>
            </div>
            <p>{t("demoRates")}</p>
            {calc.days > 0 && (
              <div className="estimated-box">
                <span>
                  {calc.days} {t("days")}
                </span>
                <strong>{money(calc.total)}</strong>
                {calc.discountDh > 0 && (
                  <small>
                    {t("discount")}: -{money(calc.discountDh)} ({calc.discountPercent}%)
                  </small>
                )}
                <small>{t("estimateNote")}</small>
              </div>
            )}
            <div className="deposit-box">
              <span>{t("deposit")}</span>
              <strong>{money(vehicle.deposit)}</strong>
              <small>{t("depositNote")}</small>
            </div>
            {unavailable ? (
              <span className="btn btn-ghost full-width" aria-disabled="true">
                {t("unavailableForDates")}
              </span>
            ) : (
              <Link
                className="btn btn-red full-width"
                href={`/reservation?vehicle=${vehicle.slug}`}
              >
                {t("request")} <ArrowRight size={18} />
              </Link>
            )}
            <a
              className="btn btn-dark full-width"
              href={`https://wa.me/${agency.whatsapp}?text=${encodeURIComponent(`Bonjour, je souhaite des renseignements pour ${vehicle.brand} ${vehicle.model}.`)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={17} />
              {t("whatsapp")}
            </a>
            <p className="micro muted">{t("availability")}</p>
          </div>
        </aside>
      </div>
      {similar.length > 0 && (
        <section className="section section-soft similar-section">
          <div className="container">
            <div className="section-heading">
              <span className="eyebrow">{t("similar")}</span>
              <h2>{t("similar")}</h2>
            </div>
            <div className="cards-grid">
              {similar.map((v) => (
                <VehicleCard key={v.slug} vehicle={v} />
              ))}
            </div>
          </div>
        </section>
      )}
      <ContactCta />
      <dialog
        ref={dialog}
        className="image-dialog"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <button
          type="button"
          aria-label={t("close")}
          className="dialog-close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <img
          src={vehicle.gallery[imageIndex]||vehicle.image||'/icon.svg'}
          alt={vehicleAlt(vehicle, locale)}
        />
      </dialog>
      <div className="mobile-booking-bar">
        <span>
          {money(vehicle.price)}{" "}
          <small>/ {t("perDay").replace("DH/", "")}</small>
        </span>
        {unavailable ? (
          <span className="btn btn-ghost" aria-disabled="true">
            {t("unavailableForDates")}
          </span>
        ) : (
          <Link
            href={`/reservation?vehicle=${vehicle.slug}`}
            className="btn btn-red"
          >
            {t("request")}
          </Link>
        )}
      </div>
    </>
  );
}
function Spec({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="spec">
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
