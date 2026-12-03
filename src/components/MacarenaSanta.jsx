export default function MacarenaSanta({ size = 112, label = 'Santa Claus dancing the Macarena' }) {
  return (
    <div className="macarena-santa-wrap" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 160 160"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        className="macarena-santa"
      >
        {/* Soft snowy shadow */}
        <ellipse cx="80" cy="148" rx="38" ry="7" fill="rgba(17, 56, 45, 0.18)" />

        {/* Boots */}
        <g className="santa-legs">
          <rect x="61" y="122" width="14" height="20" rx="5" fill="#1d2220" />
          <ellipse cx="64" cy="141" rx="10" ry="5" fill="#1d2220" />
          <rect x="85" y="122" width="14" height="20" rx="5" fill="#1d2220" />
          <ellipse cx="96" cy="141" rx="10" ry="5" fill="#1d2220" />
        </g>

        {/* Dancing torso & hips */}
        <g className="santa-body">
          {/* Red coat */}
          <path
            d="M52 72 C52 60, 108 60, 108 72 L113 122 C113 128, 47 128, 47 122 Z"
            fill="#b71f30"
          />
          {/* White coat hem & center trim */}
          <rect x="46" y="116" width="68" height="11" rx="5.5" fill="#ffffff" />
          <rect x="75" y="66" width="10" height="54" rx="4" fill="#ffffff" />

          {/* Belt & gold buckle */}
          <rect x="49" y="97" width="62" height="10" rx="3" fill="#1d2220" />
          <rect
            x="70"
            y="95"
            width="20"
            height="14"
            rx="3"
            fill="none"
            stroke="#e0aa3e"
            strokeWidth="3.5"
          />

          {/* Left Arm (viewer's left = Santa's right arm) */}
          <g className="santa-arm-left">
            <path
              d="M54 74 C38 78, 30 92, 34 102"
              fill="none"
              stroke="#b71f30"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <circle cx="34" cy="102" r="7" fill="#ffffff" />
            <circle cx="33" cy="105" r="6" fill="#f7c8ae" />
          </g>

          {/* Right Arm (viewer's right = Santa's left arm) */}
          <g className="santa-arm-right">
            <path
              d="M106 74 C122 78, 130 92, 126 102"
              fill="none"
              stroke="#b71f30"
              strokeWidth="13"
              strokeLinecap="round"
            />
            <circle cx="126" cy="102" r="7" fill="#ffffff" />
            <circle cx="127" cy="105" r="6" fill="#f7c8ae" />
          </g>

          {/* Head */}
          <g className="santa-head">
            <circle cx="80" cy="48" r="21" fill="#f7c8ae" />
            {/* Rosy cheeks */}
            <circle cx="68" cy="51" r="4" fill="#ee8585" opacity="0.7" />
            <circle cx="92" cy="51" r="4" fill="#ee8585" opacity="0.7" />
            {/* Eyes */}
            <circle cx="72" cy="44" r="2.5" fill="#1d2220" />
            <circle cx="88" cy="44" r="2.5" fill="#1d2220" />
            {/* Nose */}
            <circle cx="80" cy="49" r="3.5" fill="#e2726e" />
            {/* Fluffy beard & mustache */}
            <path
              d="M59 51 C59 73, 101 73, 101 51 C96 58, 88 60, 80 60 C72 60, 64 58, 59 51 Z"
              fill="#ffffff"
            />
            <path
              d="M66 53 Q73 48 80 54 Q87 48 94 53 Q88 59 80 57 Q72 59 66 53 Z"
              fill="#ffffff"
            />
            {/* Happy mouth */}
            <path
              d="M75 58 Q80 63 85 58"
              fill="none"
              stroke="#b71f30"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Santa hat */}
            <path
              d="M58 37 C60 15, 93 10, 107 24 C112 29, 114 35, 116 39 C106 37, 98 31, 86 32 Z"
              fill="#b71f30"
            />
            <rect x="56" y="33" width="48" height="9" rx="4.5" fill="#ffffff" />
            <circle className="santa-pom" cx="117" cy="40" r="6.5" fill="#ffffff" />
          </g>
        </g>

        {/* Musical notes */}
        <g className="santa-notes" fill="#e0aa3e">
          <path d="M22 36 v-12 l8 -2 v12" stroke="#e0aa3e" strokeWidth="2.2" fill="none" />
          <circle cx="20" cy="36" r="2.8" />
          <circle cx="28" cy="34" r="2.8" />
          <path d="M134 28 v-10 l7 -2 v10" stroke="#e0aa3e" strokeWidth="2.2" fill="none" />
          <circle cx="132" cy="28" r="2.5" />
          <circle cx="139" cy="26" r="2.5" />
        </g>
      </svg>
    </div>
  );
}
