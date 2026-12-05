export interface AppReleaseNoteEntry {
  readonly version: string;
  readonly buildNumber: string;
  readonly releaseDateIso: string;
  readonly summary: string;
  readonly added: readonly string[];
  readonly improved: readonly string[];
  readonly fixed: readonly string[];
}

export interface OpenSourceLicenceEntry {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly licenceType: "MIT" | "Apache-2.0";
  readonly copyrightNotice: string;
  readonly repositoryUrl: string;
  readonly licenceText: string;
}

export const APP_BUILD_INFO = {
  appName: "Ulvenik",
  tagline: "Train. Record. Progress.",
  version: "0.1.0",
  buildNumber: "2026.11.29",
  releaseDateIso: "2026-11-29",
  supportEmail: "support@ulvenik.com",
  websiteUrl: "https://ulvenik.com",
  instagramHandle: "@ulvenik",
} as const;

export const APP_RELEASE_NOTES: readonly AppReleaseNoteEntry[] = [
  {
    version: "0.1.0",
    buildNumber: "2026.11.29",
    releaseDateIso: "2026-11-29",
    summary:
      "Initial web workspace release covering Core Training, Strength & Conditioning, Health & Goals, Timeline & Media, Sport Pack, Trainer Pack, and Account Settings.",
    added: [
      "Unified dog profiles under My Dogs and Client Dogs with Training, S&C, Sport, Health and Media tabs.",
      "Custom user-defined Rewards and Equipment libraries reusable across Training, S&C and Sport sessions.",
      "Offline-first IndexedDB persistence with Regional Preferences, DST-aware time zones, multi-language interface and Theme switching.",
    ],
    improved: [
      "Single-record multi-sport attribution preventing double-counted dog-wide totals.",
      "Share-safe Trainer Reports builder excluding Private Trainer Notes from client exports.",
      "Split-pane Desktop viewers for photos, videos, PDF documents and Calendar day events.",
    ],
    fixed: [
      "Consistent date/time and unit display formatting without altering underlying saved numbers or dates.",
      "Separated Homework Details review actions from row navigation.",
    ],
  },
];

const MIT_BODY = (holder: string) =>
  `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL ${holder.toUpperCase()} BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const APACHE_BODY =
  `Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0\n\nUnless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.`;

export const OPEN_SOURCE_LICENCES: readonly OpenSourceLicenceEntry[] = [
  {
    id: "next",
    name: "Next.js",
    version: "16.4.6",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) 2026 Vercel, Inc.",
    repositoryUrl: "https://github.com/vercel/next.js",
    licenceText: MIT_BODY("Vercel, Inc."),
  },
  {
    id: "react",
    name: "React",
    version: "19.3.0",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Meta Platforms, Inc. and affiliates.",
    repositoryUrl: "https://github.com/facebook/react",
    licenceText: MIT_BODY("Meta Platforms, Inc."),
  },
  {
    id: "dexie",
    name: "Dexie.js",
    version: "4.4.7",
    licenceType: "Apache-2.0",
    copyrightNotice: "Copyright (c) 2014-2026 David Fahlander",
    repositoryUrl: "https://github.com/dexie/Dexie.js",
    licenceText: APACHE_BODY,
  },
  {
    id: "zustand",
    name: "Zustand",
    version: "5.1.0",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) 2019 Paul Henschel",
    repositoryUrl: "https://github.com/pmndrs/zustand",
    licenceText: MIT_BODY("Paul Henschel"),
  },
  {
    id: "gsap",
    name: "GSAP",
    version: "3.15.1",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) GreenSock",
    repositoryUrl: "https://github.com/greensock/GSAP",
    licenceText: MIT_BODY("GreenSock"),
  },
  {
    id: "lenis",
    name: "Lenis",
    version: "1.3.29",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Studio Freight / darkroom.engineering",
    repositoryUrl: "https://github.com/darkroomengineering/lenis",
    licenceText: MIT_BODY("darkroom.engineering"),
  },
  {
    id: "pdf-lib",
    name: "pdf-lib",
    version: "1.17.1",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Andrew Dillon",
    repositoryUrl: "https://github.com/Hopding/pdf-lib",
    licenceText: MIT_BODY("Andrew Dillon"),
  },
  {
    id: "tanstack-virtual",
    name: "@tanstack/react-virtual",
    version: "3.14.28",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Tanner Linsley",
    repositoryUrl: "https://github.com/TanStack/virtual",
    licenceText: MIT_BODY("Tanner Linsley"),
  },
  {
    id: "react-easy-crop",
    name: "react-easy-crop",
    version: "6.2.5",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Valentin Hervieu",
    repositoryUrl: "https://github.com/ValentinH/react-easy-crop",
    licenceText: MIT_BODY("Valentin Hervieu"),
  },
  {
    id: "tailwindcss",
    name: "Tailwind CSS",
    version: "4.3.3",
    licenceType: "MIT",
    copyrightNotice: "Copyright (c) Tailwind Labs, Inc.",
    repositoryUrl: "https://github.com/tailwindlabs/tailwindcss",
    licenceText: MIT_BODY("Tailwind Labs, Inc."),
  },
];
