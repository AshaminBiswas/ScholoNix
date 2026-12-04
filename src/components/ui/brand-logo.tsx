import React from "react";
import Image from "next/image";
import Link from "next/link";
import { resolveStaticAssetUrl, STATIC_MEDIA_ASSETS } from "@/lib/media/static-assets";

export interface BrandLogoProps {
  /**
   * "full" = horizontal logo (icon + "ScholoNix" text)
   * "icon" = book mark icon only
   * "stacked" = vertical layout (icon on top, text below)
   */
  variant?: "full" | "icon" | "stacked";
  className?: string;
  imgClassName?: string;
  href?: string;
  asLink?: boolean;
  priority?: boolean;
  alt?: string;
}

export function BrandLogo({
  variant = "full",
  className = "",
  imgClassName = "",
  href = "/",
  asLink = true,
  priority = true,
  alt = "ScholoNix",
}: BrandLogoProps) {
  let src = resolveStaticAssetUrl(STATIC_MEDIA_ASSETS.logoFull);
  let width = 158;
  let height = 36;
  let defaultImgClass = "h-8 sm:h-9 w-auto object-contain";

  if (variant === "icon") {
    src = resolveStaticAssetUrl(STATIC_MEDIA_ASSETS.logoIcon);
    width = 36;
    height = 36;
    defaultImgClass = "h-8 w-8 sm:h-9 sm:w-9 object-contain";
  } else if (variant === "stacked") {
    src = resolveStaticAssetUrl(STATIC_MEDIA_ASSETS.logoStacked);
    width = 90;
    height = 90;
    defaultImgClass = "h-16 w-auto object-contain";
  }

  const imageElement = (
    <>
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        className={`${defaultImgClass} max-w-full dark:brightness-125 dark:contrast-110 dark:drop-shadow-[0_1px_10px_rgba(167,139,250,0.45)] ${imgClassName}`.trim()}
      />
      <span className="sr-only">School Management SaaS</span>
    </>
  );

  if (!asLink) {
    return <div className={`inline-flex items-center ${className}`.trim()}>{imageElement}</div>;
  }

  return (
    <Link
      href={href}
      className={`inline-flex items-center transition-transform hover:opacity-95 ${className}`.trim()}
      aria-label="ScholoNix Home"
    >
      {imageElement}
    </Link>
  );
}
