import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface MediaCarouselProps {
  images: string[];
  altPrefix?: string;
  aspectClass?: string;
}

export function MediaCarousel({
  images,
  altPrefix = 'Media',
  aspectClass = 'aspect-[4/5]',
}: MediaCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) return null;

  const scrollToSlide = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(images.length - 1, index));
    setActiveIndex(clamped);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({
      left: clamped * track.clientWidth,
      behavior: reduced ? 'auto' : 'smooth',
    });
  };

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    if (idx !== activeIndex) setActiveIndex(idx);
  };

  return (
    <section
      className="relative w-full h-full select-none"
      aria-roledescription="carousel"
      aria-label={`${altPrefix} gallery`}
    >
      <div
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="Slides"
        onScroll={handleScroll}
        className={`media-carousel-track w-full h-full ${aspectClass}`}
      >
        {images.map((url, idx) => (
          <div
            key={`${url}-${idx}`}
            role="group"
            aria-roledescription="slide"
            aria-label={`${idx + 1} of ${images.length}`}
            className="media-carousel-slide relative w-full h-full flex items-center justify-center bg-black"
          >
            <img
              src={url}
              alt={`${altPrefix} ${idx + 1}`}
              className="w-full h-full object-cover"
              loading={idx === 0 ? 'eager' : 'lazy'}
            />
          </div>
        ))}
      </div>

      {images.length > 1 && (
        <>
          <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 flex items-center justify-between z-10">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={(e) => {
                e.stopPropagation();
                scrollToSlide(activeIndex === 0 ? images.length - 1 : activeIndex - 1);
              }}
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={(e) => {
                e.stopPropagation();
                scrollToSlide(activeIndex === images.length - 1 ? 0 : activeIndex + 1);
              }}
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <nav
            aria-label="Choose a slide"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 z-10"
          >
            {images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                aria-current={activeIndex === idx ? 'true' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  scrollToSlide(idx);
                }}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  activeIndex === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                }`}
              />
            ))}
          </nav>
        </>
      )}

      <p className="visually-hidden" role="status" aria-live="polite">
        {`Slide ${activeIndex + 1} of ${images.length}`}
      </p>
    </section>
  );
}
