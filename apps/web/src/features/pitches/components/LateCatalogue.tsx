"use client";

import dynamic from "next/dynamic";

/*
 * Only a page that was built while the API was down needs these screens, so their code stays
 * out of every other page.
 */

export const LatePitchList = dynamic(() => import("./LateScreens").then((screens) => screens.LatePitchList));
export const LateFeatured = dynamic(() => import("./LateScreens").then((screens) => screens.LateFeatured));
export const LatePitch = dynamic(() => import("./LateScreens").then((screens) => screens.LatePitch));
