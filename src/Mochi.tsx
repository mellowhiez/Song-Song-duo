import { useId } from 'react'
import { motion } from 'motion/react'
import { progress } from './together.ts'

const outline = '#67392e',
  milk = '#fff8e9',
  apricot = '#e98741'
const spring = { type: 'spring', stiffness: 115, damping: 15 } as const
export function CatBadge() {
  return (
    <svg viewBox="0 0 38 34" width="30" height="27" aria-hidden="true">
      <path
        d="M4 14 5 4Q6 1 14 8Q19 6 24 8Q32 1 33 4L34 14C40 25 31 31 19 31S-2 25 4 14Z"
        fill="#ffbd68"
        stroke={outline}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <ellipse cx="19" cy="23" rx="10.5" ry="6.6" fill={milk} />
      <path d="M15 8l1 3m3-3v4m4-4-1 3" stroke={apricot} strokeLinecap="round" strokeWidth="2.3" />
      <g fill={outline}>
        <circle cx="12" cy="18" r="1.8" />
        <circle cx="26" cy="18" r="1.8" />
        <path
          d="M16 22q1.5 2.6 3 0 1.5 2.6 3 0"
          fill="none"
          stroke={outline}
          strokeLinecap="round"
          strokeWidth="1.6"
        />
      </g>
    </svg>
  )
}
export function Mochi({ days, happy }: { days: number; happy: boolean }) {
  const { size, level } = progress(days)
  const uid = useId().replace(/[^a-z0-9]/gi, '')
  const fur = 'url(#fur' + uid + ')'
  const bodyScale = 1 + 0.9 * size
  return (
    <svg viewBox="0 0 360 208" aria-hidden="true" className="mochiArt">
      <defs>
        <linearGradient id={'fur' + uid} x1="0" x2="0.12" y1="0" y2="1">
          <stop stopColor="#ffda94" />
          <stop offset=".65" stopColor="#ffb85e" />
          <stop offset="1" stopColor="#f69b4d" />
        </linearGradient>
        <path id={'star' + uid} d="M0 -9 Q1 -1 7 0Q1 1 0 9Q-1 1 -7 0Q-1 -1 0 -9" />
      </defs>
      <g fill="#fff" opacity=".64">
        <path d="M-12 79Q-4 59 16 63Q26 36 50 52Q57 55 58 64Q74 63 79 79Z" />
        <path d="M309 96Q315 84 324 87Q335 60 357 80Q372 77 378 96Z" />
      </g>
      <g fill="#fffbdb">
        {[
          [82, 43],
          [281, 29],
          [259, 92],
          [54, 112],
          [315, 69],
          [106, 86],
        ].map(([x, y], i) => (
          <g transform={'translate(' + x + ' ' + y + ') scale(' + (i % 2 ? 0.74 : 1) + ')'} key={x}>
            <use href={'#star' + uid} className="mochiStar" style={{ animationDelay: -i * 0.55 + 's' }} />
          </g>
        ))}
      </g>
      <path d="M-8 157Q56 133 163 151T370 148V214H-8Z" fill="var(--mat)" />
      <ellipse cx="179" cy="182" rx="123" ry="12.5" fill="#b86a41" opacity=".13" />
      <g stroke={outline} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#e68075" d="M86 171 C58 185 98 198 179 198 S300 184 272 171Z" />
        <ellipse cx="179" cy="173" rx="99" ry="19" fill="#ffb1a0" />
        <path d="M93 175q2 4 24 7M266 175q-2 4-24 7" stroke="#ffe2d0" strokeWidth="3" />
        <ellipse cx="179" cy="172" rx="69" ry="10.5" stroke="none" fill="#ba6256" opacity=".35" />
        <g className="mochiBreath">
          <motion.g animate={{ x: 34 * size }} transition={spring}>
            <g className="mochiTail">
              <path
                d="M205 152Q271 174 250 128C241 113 258 103 268 116C303 173 247 195 204 173Z"
                fill={fur}
              />
              <path
                d="M252 128Q257 121 270 122M256 144Q266 139 276 143M249 159Q257 159 265 167"
                stroke={apricot}
                strokeWidth="5"
              />
              <path
                d="M249.5 123Q246 113 256 112Q264 111 268 120Q258 117 249.5 123Z"
                stroke="none"
                fill={milk}
              />
            </g>
          </motion.g>
          <motion.g
            style={{ transformOrigin: '180px 173px', transformBox: 'view-box' }}
            animate={{ scaleX: bodyScale, scaleY: 1 + size * 0.16 }}
            transition={spring}
          >
            <path
              d="M145 105C138 118 121 140 132 161C141 182 218 182 228 161C239 140 222 118 215 105Z"
              fill={fur}
            />
            <path d="M137 133l8 2m-12 10 8 2m82-14-8 2m12 10-8 2" stroke={apricot} strokeWidth="4" />
            <path
              d="M147 164C144 151 155 118 180 122C205 118 216 151 213 164C207 177 153 177 147 164Z"
              fill={milk}
              stroke="none"
            />
          </motion.g>
          {[-1, 1].map((d) => (
            <g key={d}>
              <motion.g animate={{ x: d * 39 * size }} transition={spring}>
                <ellipse cx={180 + 35 * d} cy="168.5" rx="15" ry="11.2" fill={milk} />
                <path d={'M' + (180 + 38 * d) + ' 179v-4m' + -6 * d + ' 4v-4'} strokeWidth="1.9" />
              </motion.g>
              <motion.g animate={{ x: d * size * 16, y: happy ? -5 : 0 }} transition={spring}>
                <path
                  transform={'translate(180 0) scale(' + d + ' 1)'}
                  d="M14 128Q6 148 18 152Q31 157 31 135"
                  fill={milk}
                />
              </motion.g>
            </g>
          ))}
          <motion.g animate={{ y: -size * 8 }} transition={spring}>
            <path d="M145 107V119Q180 133 215 119V107" fill={level >= 1 ? '#71c4ad' : '#f07368'} />
            <circle cx="180" cy="128" r="8.2" fill="#ffce47" strokeWidth="2.1" />
            <path d="M178 130h4m-2 0v5" strokeWidth="1.9" />
            <circle cx="177" cy="125" r="2" fill="#fff5cb" stroke="none" />
            <motion.g
              animate={{ scale: 1 + 0.2 * size }}
              transition={spring}
              style={{ transformOrigin: '180px 120px', transformBox: 'view-box' }}
            >
              <g className="mochiHead">
                <path
                  d="M123 69Q119 49 125 29Q128 20 137 25Q151 31 159 41Q179 35 201 41Q210 31 223 25Q232 20 235 29Q241 49 237 69C247 82 246 100 231 110C210 125 151 125 129 110C114 100 113 82 123 69Z"
                  fill={fur}
                  strokeWidth="3.1"
                />
                <g fill="#ff9987" stroke="#bd6643" strokeWidth="1.6">
                  <path d="M131 56Q128 36 132 33Q140 35 149 46Q140 49 131 56Z" />
                  <path d="M229 56Q232 36 228 33Q220 35 211 46Q220 49 229 56Z" />
                </g>
                <path
                  fill={apricot}
                  stroke="none"
                  d="M162 42Q169 63 172 54L170 41M175 40Q180 71 185 40M190 41L188 54Q191 63 198 42M120 81q19 3 14 7l-15-1m121-6q-19 3-14 7l15-1"
                />
                <path
                  fill={milk}
                  stroke="none"
                  d="M122 95Q146 108 165 89Q180 76 195 89Q214 108 238 95C230 126 130 126 122 95Z"
                />
                {[-1, 1].map((d) => (
                  <g key={d} transform={'translate(180 0) scale(' + d + ' 1)'}>
                    <ellipse cx="36" cy="91" rx="9.6" ry="5.4" fill="#fc8e7d" stroke="none" />
                    {happy ? (
                      <path d="M16 79Q22 66 30 79" fill="none" strokeWidth="4" />
                    ) : (
                      <g className="mochiEye" stroke="none">
                        <ellipse cx="23" cy="77" rx="6.3" ry="7.6" fill="#4a302a" />
                        <circle cx={23 - 2 * d} cy="74" r="2.4" fill="white" />
                        <circle cx={23 + 2 * d} cy="80.7" r="1.1" fill="#ffcb89" />
                      </g>
                    )}
                    <path d="M53 89l15-3m-14 10 13 3" strokeWidth="2.1" />
                  </g>
                ))}
                {happy && <path d="M174 90Q180 110 186 90Z" fill="#f68284" strokeWidth="2" />}
                <path d="M176 84Q180 82 184 84L180 88Z" fill="#9d5647" strokeWidth="1.6" />
                <path d="M170 89q5 7 10-1 5 8 10 1" fill="none" strokeWidth="2.4" />
              </g>
            </motion.g>
          </motion.g>
        </g>
        <g transform="translate(43 165)" stroke="#754636" strokeWidth="2.2">
          <path d="M11 6Q44 1 31 12T62 25" fill="none" />
          <circle r="17.4" fill="#afa0f3" />
          <path
            d="M-16 -6Q-3 -6 11 12M-11 -12Q2 -9 15 6M-15 3Q-5 2 5 15M-3 -15l-2 4M5 -15l-3 7m10-4-4 7M-10 5l-2 5"
            fill="none"
            stroke="#7965bf"
            strokeWidth="2.4"
          />
        </g>
        <g transform="translate(310 160)" stroke="#754636" strokeWidth="2.1">
          <path d="M-2 5Q-20 4 -22 -13Q-3 -15 -2 5M1 6Q1 -16 19 -14Q20 1 1 6" fill="#95bf88" />
          <path d="M-2 7L1-27" fill="none" />
          {[0, 72, 144, 216, 288].map((turn) => (
            <ellipse
              key={turn}
              transform={'rotate(' + turn + ' 1 -28)'}
              cx="1"
              cy="-38"
              rx="6"
              ry="7"
              fill="#fff9e0"
              stroke="none"
            />
          ))}
          <circle cx="1" cy="-28" r="5.8" fill="#ffc547" stroke="none" />
          <path d="M-15 1H15L12 19Q0 23 -12 19Z" fill="#f9c584" />
          <rect x="-17" y="-2" width="34" height="7" rx="3" fill="#ffdfae" />
        </g>
      </g>
    </svg>
  )
}
