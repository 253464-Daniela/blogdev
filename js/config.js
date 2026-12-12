/**
 * Configuración personal del blog de Mich.
 * Puedes editar aquí tu nombre, contraseña, preguntas del quiz,
 * enlace de YouTube y tu usuario/API key de Last.fm para Apple Music.
 */
window.MICH_BLOG_CONFIG = {
  siteTitle: "mich",

  // Enlace de la ventana en el Minibar -> tu canal personal de YouTube
  youtubeUrl: "https://www.youtube.com/channel/UCiDuKcZQ2M6QzfKoPz_IVpg",
  youtubeHandle: "youtube.com/channel/UCiDuK…",

  // Playlist de Apple Music que se abre al hacer clic en el boombox.
  // Apple Music -> playlist -> ... -> Compartir -> Copiar enlace, y pégalo aquí.
  // Ejemplo: "https://music.apple.com/mx/playlist/mi-playlist/pl.xxxxxxxx"
  // Si lo dejas vacío, se usa la tarjeta de Last.fm.
  applePlaylistUrl: "https://music.apple.com/mx/playlist/canciones-favs/pl.u-leyll8lUMmjom13",

  // Configuración de Apple Music + Last.fm en el reproductor del Minibar
  // 1. Crea una cuenta gratis en https://www.last.fm y conecta tu Apple Music
  // 2. Obtén tu API key gratis en https://www.last.fm/api/account/create
  // 3. Coloca aquí tu usuario y API key para mostrar en vivo lo que escuchas:
  lastfm: {
    username: "MichMont06",
    apiKey: "",   // ejemplo: "TU_API_KEY_DE_LASTFM"
    appleMusicProfileUrl: "https://music.apple.com",
    fallbackTrack: {
      title: "Glue Song",
      artist: "beabadoobee",
      album: "Glue Song - Single",
      nowPlaying: true
    }
  },

  // Contraseña de "my camera" (también se revela al ganar el quiz)
  cameraPassword: "mich2026",

  // Preguntas del juego "¿no te la sabes?" para desbloquear la contraseña
  quizQuestions: [
    {
      question: "1. ¿qué tipo de música escucho probablemente más seguido?",
      options: [
        "canciones tristes",
        "pop",
        "probablemente k-pop",
        "cumbias"
      ],
      correctIndex: 0
    },
    {
      question: "2. ¿qué detalle romántico me haría más ilusión?",
      options: [
        "un peluche gigante",
        "flores y notas escritas a mano",
        "una cena en un restaurante carísimo",
        "que me presten su sudadera"
      ],
      correctIndex: 1
    },
    {
      question: "3. ¿cuál es mi comida favorita de todos los tiempos? y si me regalas eso me caso contigo",
      options: [
        "tacos al pastor",
        "aguachile",
        "caldo de res",
        "pasta"
      ],
      correctIndex: 1
    },
    {
      question: "4. ¿cuál fue mi primera gran desilusión de niña?",
      options: [
        "la separación de One Direction",
        "descubrir que Santa no existía",
        "que mi mamá regalara mis barbies",
        "que se me rompiera mi juguete preferido"
      ],
      correctIndex: 0
    },
    {
      question: "5. ¿cuál es el libro que más me ha marcado?",
      options: [
        "El Alquimista",
        "El Principito",
        "Los ojos de mi princesa",
        "La casa de los espíritus"
      ],
      correctIndex: 1
    },
    {
      question: "6. ¿cuál es el apodo que más amo que me digan?",
      options: [
        "Mafalda",
        "Chili",
        "Negrita",
        "Michi"
      ],
      correctIndex: 0
    },
    {
      question: "7. ¿qué preferiría mil veces que me regalen?",
      options: [
        "un ramo enorme de flores",
        "una caja de chocolates caros",
        "cartas hechas a mano",
        "un peluche gigante"
      ],
      correctIndex: 2
    }
  ],

  // Fotos iniciales para la galería de "my camera" (además puedes subir fotos desde la web)
  starterPics: [
    {
      id: "pic-1",
      caption: "cielo rosita",
      date: "11.12.26",
      category: "cielo",
      palette: ["#f7c6d9", "#fbe9c8"],
      scene: "sunset"
    },
    {
      id: "pic-2",
      caption: "yo en el espejo ♡",
      date: "08.12.26",
      category: "yo",
      palette: ["#e4c7db", "#fce8f0"],
      scene: "mirror"
    },
    {
      id: "pic-3",
      caption: "cafecito de tarde",
      date: "03.12.26",
      category: "camara",
      palette: ["#e6d2c3", "#faf0dc"],
      scene: "coffee"
    },
    {
      id: "pic-4",
      caption: "florecitas",
      date: "27.11.26",
      category: "camara",
      palette: ["#d9e4c9", "#fae6ee"],
      scene: "flowers"
    },
    {
      id: "pic-5",
      caption: "paseo con cámara",
      date: "19.11.26",
      category: "camara",
      palette: ["#d6dceb", "#f4d4e1"],
      scene: "film"
    },
    {
      id: "pic-6",
      caption: "nubes de algodón",
      date: "10.11.26",
      category: "cielo",
      palette: ["#e9cfe0", "#fff5df"],
      scene: "clouds"
    }
  ],

  // Mensajes iniciales del Guestbook
  starterGuestbook: []
};
