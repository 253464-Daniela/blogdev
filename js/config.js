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
  cameraPassword: "DaNe06",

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
      caption: "por muchas fotos más con mi íntimo amigo snoopy",
      date: "11.12.26",
      category: "yo",
      dataUrl: "img/snoopy-pic.jpg"
    }
  ],

  // Posts del día a día (agrega aquí nuevos objetos al principio para publicar más posts)
  posts: [
    {
      id: "post-1",
      title: "sobre extrañar y soltar ♡",
      date: "12/12/2026",
      paragraphs: [
        "Ayer estuve pensando mucho en que existe la idea rara de que para demostrar que eres fuerte tienes que hacer como si nada te doliera, como si borrar recuerdos fuera una competencia. Pero la verdad es que no extrañar a alguien o a un lugar, una etapa, una versión de tu vida no te hace más fuerte. Al contrario creo que extrañar solo significa que eso fue real, que ocupó un espacio importante y que dejó huella en ti. Todas la personas que han estado en mi vida me han marcado de alguna u otra forma y eso me alegra ya que de cada persona he aprendido una lección buena o mala.",
        "Y algo que me ha costado entender pero creo que ya lo tengo mucho más claro, es que se puede extrañar con todo el corazón y aun así no querer volver. Se puede sentir nostalgia y, al mismo tiempo, tener la certeza de que soltar fue lo mejor, de que ya no quedaba nada más por intentar y de que insistir solo habría alargado algo que ya había cumplido su ciclo.",
        "También está esa nostalgia silenciosa por los amigos que se van quedando en el camino. No siempre porque haya pasado algo malo, sino porque la vida nos lleva por rutas distintas, cambian los horarios, las ciudades o simplemente las prioridades de cada uno. Muchas veces extraño esas pláticas, las risas sin motivo o la facilidad con la que antes nos veíamos todos los días duele de una forma rara pero es parte de crecer supongo, pero al mismo tiempo agradezco haber coincidido con ellos en el momento exacto en que los necesitaba.",
        "Además, muchas veces ni siquiera extrañamos a la persona o al lugar en sí, extrañamos quiénes éramos cuando estábamos ahí. Extrañamos la versión de nosotros mismos que habitaba esos momentos, las rutinas que construimos, lo que idealizamos en nuestra cabeza y hasta ese futuro que llegamos a soñar aunque nunca haya pasado.",
        "Al final, aceptar que duele un poquito o que se echa de menos no te regresa al punto de partida. Solo confirma que se vivió de verdad, que se sintió bonito mientras duró y que, con todo y el final, valió la pena."
      ]
    }
  ],

  // Conexión a Supabase para guardar y compartir los mensajes del Guestbook
  // 1. Crea un proyecto gratis en https://supabase.com
  // 2. En Project Settings -> API copia tu Project URL y tu anon/publishable key aquí:
  supabase: {
    url: "https://lgsstzopqscvxyrcupoj.supabase.co",
    anonKey: "sb_publishable_bU2XabLIbSMJmq7eL4Bl0Q_lcDjm6X4"
  },

  // Mensajes iniciales del Guestbook
  starterGuestbook: []
};
