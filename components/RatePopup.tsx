"use client";
import { useEffect, useState } from "react";

export default function RatePopup() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const already = localStorage.getItem("tn_rated");
    if (already) return;
    const t = setTimeout(() => setShow(true), 90000); // 1.5 mins
    return () => clearTimeout(t);
  }, []);

  if (!show) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-[999] flex items-center justify-center p-4">
      <div className="bg-white text-gray-900 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
        <div className="text-3xl mb-2">⭐⭐⭐⭐⭐</div>
        <h3 className="font-bold text-lg text-gray-900">Enjoying TaskNest?</h3>
        <p className="text-sm text-gray-600 mt-1">
          You’ve spent 2 mins with us. Help others trust us – 30 sec review?
        </p>
        <a
          href="https://www.trustpilot.com/evaluate/tasknest.name.ng"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            localStorage.setItem("tn_rated", "1");
            setShow(false);
          }}
          className="mt-4 block w-full bg-[#00b67a] hover:bg-[#009e6a] text-white py-3 rounded-xl font-bold transition"
        >
          Rate on Trustpilot
        </a>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem("tn_rated", "1");
            setShow(false);
          }}
          className="mt-2 text-sm text-gray-500 hover:text-gray-700 cursor-pointer"
        >
          Maybe later
        </button>
      </div>
    </div>
  );
}
