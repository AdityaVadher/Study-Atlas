"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import "./first-tour.css";

const steps = [
  ["home", "Start with one thing", "Add a task on Today. Pick another day in the week strip, or open Calendar to plan the month."],
  ["notes", "Make the page yours", "Write in Notes, mark up a PDF or clip a tricky bit into a side note. Library keeps your files together."],
  ["focus", "Give it a little time", "Choose a task and start Focus. The tiny timer follows you back to your notes, so you can pause there too."],
  ["flashcards", "See what stuck", "Try answering before you flip a card. Rate how it felt and Cards will schedule your next review."],
  ["more", "When you’re ready for more", "Practise past papers in Questions or ask AI for help. Track chapters in Course Track and spot patterns in Analysis. Replay this tour in Settings."],
] as const;

export function FirstTour() {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [point, setPoint] = useState({x:0, y:0, width:0, hidden:false, right:1, bottom:false});
  const router = useRouter();
  const [page, title, message] = steps[index];
  const finish = () => router.replace("/", {scroll:false});

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const bar = document.querySelector<HTMLElement>(".folio-tabbar");
      const bottom = Boolean(bar?.offsetWidth);
      const nav = bottom ? bar : document.querySelector(".atlas-nav");
      const tab = nav?.querySelector(bottom ? `:scope > [data-page="${page}"]` : `.atlas-links [data-page="${page}"]`);
      const element = tab ?? nav?.querySelector(".folio-more-trigger, .folio-tabbar-trigger");
      const box = element?.getBoundingClientRect();
      setPoint({
        x: box ? box.left + box.width/2 : window.innerWidth/2,
        bottom,
        y: box ? (bottom ? window.innerHeight-box.top : box.bottom) : 12,
        width: box?.width ?? 0,
        right: box && box.left + box.width/2 > window.innerWidth/2 ? -1 : 1,
        hidden: page !== "more" && !tab,
      });
    };
    measure();
    const resize = new ResizeObserver(measure);
    const navs = document.querySelectorAll(".atlas-nav, .folio-tabbar");
    navs.forEach(nav => resize.observe(nav));
    const changes = new MutationObserver(measure);
    navs.forEach(nav => changes.observe(nav,{childList:true, subtree:true}));
    window.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      changes.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [page]);

  const {right} = point;
  const edge = point.bottom ? "bottom" : "top";
  return (
    <dialog ref={dialog} className="first-tour" data-bottom={point.bottom} aria-labelledby="tour-title" aria-describedby="tour-body"
      onCancel={finish}>
      <div key={page} className="tour-mark" style={{left:point.x,[edge]:point.y}} aria-hidden="true">
        <span style={{width:point.width+6}}/>
        <svg width="128" height="109" viewBox="0 0 128 109" style={{transform:"scaleX("+right+")"}} fill="none"
          stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path pathLength="1" d="M120 103 C65 100 39 69 62 60 C83 52 75 84 45 70 Q15 58 8 12 M3 33 Q5 18 8 10 L23 25"/>
        </svg>
      </div>
      <section className="tour-paper" style={{[edge]:point.y+115,left:`clamp(min(202px,50vw), ${point.x+right*110}px, max(50vw,100vw - 202px))`}}>
        <div className="tour-top">
          <span>Study Atlas · {index+1} of {steps.length}</span>
          <button onClick={finish}>Skip tour</button>
        </div>
        <div key={index} className="tour-copy" aria-live="polite" aria-atomic="true">
          <h2 id="tour-title">{title}</h2>
          <p id="tour-body">{point.hidden && "Open More to find this. "}{message}</p>
        </div>
        <div className="tour-bottom">
          <button disabled={!index} onClick={()=>setIndex(index-1)}>Back</button>
          <button className="tour-next" onClick={()=>index===steps.length-1 ? finish() : setIndex(index+1)}>
            {index===steps.length-1 ? "Let’s begin" : "Next"} <ArrowRight size={16}/>
          </button>
        </div>
      </section>
    </dialog>
  );
}
