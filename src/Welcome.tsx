import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Brand } from './ui.tsx'
import './welcome.css'

function WelcomeMochi() {
  return (
    <svg className="helloArt" viewBox="0 0 320 262" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="welcomeGold" x1=".25" x2=".25" y1="0" y2="1">
          <stop stopColor="#ffdf9c" />
          <stop offset=".7" stopColor="#ffbb62" />
          <stop offset="1" stopColor="#ffa552" />
        </linearGradient>
        <linearGradient id="welcomePaper" x2="0" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#fff8f1" />
        </linearGradient>
        <path id="welcomeHeart" d="M0 12C-4 8-15 3-13-5Q-9-15 0-7Q8-15 13-5C16 3 4 9 0 12Z" />
        <path id="welcomeStar" d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12Z" />
      </defs>
      <ellipse cx="161" cy="234" rx="108" ry="10" fill="#845344" opacity=".11" />
      <g className="helloStars">
        <use href="#welcomeStar" x="49" y="103" fill="#ffbb44" />
        <use href="#welcomeStar" x="256" y="54" fill="#ffb857" />
        <use href="#welcomeStar" x="274" y="155" fill="#86a4f7" />
        <circle cx="66" cy="75" r="3.3" fill="#9aaff8" />
        <circle cx="244" cy="26" r="3.5" fill="#ffa48e" />
      </g>
      <g className="helloHeart" fill="#ff8077" stroke="#c54e4a" strokeWidth="1.7" strokeLinejoin="round">
        <use href="#welcomeHeart" transform="translate(161 32) rotate(8)" />
        <path d="M164 26q4-4 6 0" stroke="white" strokeLinecap="round" strokeWidth="2.2" />
      </g>
      <g stroke="#67392e" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <g className="helloTail">
          <path
            fill="url(#welcomeGold)"
            d="M211 208Q267 216 257 173C251 149 274 145 281 162Q304 232 215 229Z"
          />
          <path d="M263 166q6-4 12-4M267 178l14-1m-14 14 13 5" stroke="#e58539" strokeWidth="6" />
        </g>
        <g className="helloHead">
          <path
            fill="url(#welcomeGold)"
            d="M99 100Q91 49 103 49Q112 47 137 67Q159 62 183 67Q208 47 217 49Q229 49 221 100C245 147 214 168 160 168C106 168 75 147 99 100Z"
          />
          {[-1, 1].map((side) => (
            <g transform={'translate(160 0) scale(' + side + ' 1)'} key={side}>
              <path
                d="M34 72Q50 57 55 58Q59 60 55 85Q47 76 34 72Z"
                fill="#ffa18d"
                stroke="#c96e4b"
                strokeWidth="1.8"
              />
              <path d="M63 109l-11 4m14 5-13 2M20 68l-5 12" stroke="#e68c41" strokeWidth="5" />
            </g>
          ))}
          <path d="M160 68v14" stroke="#e68c41" strokeWidth="6" />
          <path
            d="M95 128Q117 142 138 124Q160 105 182 124Q205 142 225 128Q222 163 160 165Q98 163 95 128Z"
            fill="#fff8e9"
            stroke="none"
          />
          <g className="helloEyes">
            {[134, 186].map((cx) => (
              <g key={cx} stroke="none">
                <ellipse cx={cx} cy="106" rx="7.5" ry="9" fill="#4a302a" />
                <circle cx={cx - 2} cy="102.8" r="2.8" fill="white" />
                <circle cx={cx + 2.7} cy="110.5" r="1.4" fill="#ffcb89" />
              </g>
            ))}
          </g>
          <g fill="#ff9480" stroke="none">
            <ellipse cx="119" cy="121" rx="10" ry="5.2" />
            <ellipse cx="201" cy="121" rx="10" ry="5.2" />
          </g>
          <path d="M154 122Q160 141 166 122" fill="#f58788" strokeWidth="2.1" />
          <path d="M149 120q5 7 11-1q6 8 11 1" strokeWidth="2.6" />
          <path d="M155 115Q160 113 165 115L160 119Z" strokeWidth="1.6" fill="#ad644c" />
          <path d="M101 117l-17-4m18 12-16 4m133-12 17-4m-18 12 16 4" strokeWidth="2.3" />
        </g>
        <g className="helloBook">
          <rect x="78" y="146" width="164" height="88" rx="18" fill="#819fea" />
          <rect x="78" y="141" width="164" height="88" rx="18" fill="url(#welcomePaper)" />
          <path d="M78 160Q78 141 97 141H223Q242 141 242 160V167H78Z" fill="#ff9983" />
          {[132, 188].map((x) => (
            <rect key={x} x={x - 4} y="135" width="8" height="19" rx="4" fill="#fff9ed" strokeWidth="2.4" />
          ))}
          <g stroke="none">
            {[97, 121, 179, 203].map((x, i) => (
              <g key={x}>
                <rect x={x} y="180" width="19" height="14" rx="4.5" fill={i === 1 ? '#91abfa' : '#e6e8f4'} />
                <rect x={x} y="200" width="19" height="14" rx="4.5" fill={i === 2 ? '#ffb7a6' : '#e6e8f4'} />
              </g>
            ))}
          </g>
          <use
            className="helloStamp"
            href="#welcomeHeart"
            x="160"
            y="196"
            fill="#ff8178"
            stroke="#b9514b"
            strokeWidth="2"
          />
        </g>
        <g fill="#fff6e3">
          <g className="helloPaw">
            <path d="M92 154Q84 148 77 135C60 134 59 119 68 114C65 99 81 95 87 104C100 98 108 110 102 120Q100 132 111 142Q114 159 92 154Z" />
            <g fill="#ffa792" stroke="none">
              <path d="M74 125C72 121 76 116 81 116Q86 111 91 118C97 126 92 130 87 128Q76 131 74 125Z" />
              <ellipse cx="73" cy="117" rx="3.1" ry="4" />
              <ellipse cx="80" cy="109" rx="3.3" ry="4.3" />
              <ellipse cx="94" cy="110" rx="3.2" ry="4" />
            </g>
          </g>
          <path d="M197 151C196 130 224 128 228 146C232 164 197 167 197 151Z" />
          <path d="M208 160l-1-6m10 6-1-6" strokeWidth="2" />
        </g>
      </g>
    </svg>
  )
}
export function Welcome({
  ready,
  finish,
  quick,
}: {
  ready: boolean
  finish: (show: boolean) => void
  quick: boolean
}) {
  const start = useRef(performance.now())
  const reduced = useReducedMotion()
  const [out, leave] = useState(false)
  const [slow, wait] = useState(false)
  useEffect(() => {
    if (!ready) {
      const giveTime = setTimeout(() => wait(true), 12000)
      return () => clearTimeout(giveTime)
    }
    if (reduced) {
      finish(false)
      return
    }
    const rest = Math.max(0, (quick ? 360 : 1280) - (performance.now() - start.current))
    const fade = setTimeout(() => leave(true), rest)
    const end = setTimeout(() => finish(false), rest + 210)
    return () => {
      clearTimeout(fade)
      clearTimeout(end)
    }
  }, [ready, quick, reduced, finish])
  return (
    <div className={'openingScreen' + (out ? ' leaving' : '')} role="status" aria-live="polite">
      <div className="helloContent">
        <WelcomeMochi />
        <Brand />
        <p>{slow && !ready ? 'Đợi Mochi thêm một chút nhé…' : 'Mochi đang mở lịch cho hai đứa'}</p>
        <div className="helloDots" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        {slow && !ready && (
          <button className="soft" onClick={() => location.reload()}>
            Tải lại
          </button>
        )}
      </div>
    </div>
  )
}
