// Configuración de Firebase
const firebaseConfig = {
    apiKey: "AIzaSyDQnMDQPYcLRPDqi_9Qgftw3yXaQbGBJlw",
    authDomain: "tabla-posiciones-futbol.firebaseapp.com",
    databaseURL: "https://tabla-posiciones-futbol-default-rtdb.firebaseio.com",
    projectId: "tabla-posiciones-futbol",
    storageBucket: "tabla-posiciones-futbol.appspot.com",
    messagingSenderId: "123456789012",
    appId: "1:123456789012:web:abc123def456ghi789jkl"
};

// Variables globales
let teams = [];
let editingTeamId = null;
let currentTableId = null;
let firebase, database;

// Inicializar Firebase de manera segura
function initFirebase() {
    try {
        if (typeof firebase !== 'undefined') {
            firebase.initializeApp(firebaseConfig);
            database = firebase.database();
            console.log("Firebase inicializado correctamente");
            return true;
        } else {
            console.warn("Firebase no está disponible. Funcionando en modo local.");
            return false;
        }
    } catch (error) {
        console.error("Error al inicializar Firebase:", error);
        alert("No se pudo conectar a la base de datos en línea. La aplicación funcionará en modo local.");
        return false;
    }
}

// Elementos del DOM
document.addEventListener('DOMContentLoaded', () => {
    // Intentar inicializar Firebase (si está disponible)
    const firebaseAvailable = initFirebase();
    
    const teamForm = document.getElementById('team-form');
    const cancelBtn = document.getElementById('cancel-btn');
    const submitBtn = document.getElementById('submit-btn');
    const loadTableBtn = document.getElementById('load-table-btn');
    const createTableBtn = document.getElementById('create-table-btn');
    const copyLinkBtn = document.getElementById('copy-link-btn');
    const tableIdInput = document.getElementById('table-id');
    
    // Verificar si hay un ID de tabla en la URL
    const urlParams = new URLSearchParams(window.location.search);
    const tableIdFromUrl = urlParams.get('id');
    
    if (tableIdFromUrl && firebaseAvailable) {
        tableIdInput.value = tableIdFromUrl;
        loadTableFromFirebase(tableIdFromUrl);
    } else {
        // Cargar datos guardados localmente si existen
        loadTeams();
    }

    // Event listeners
    teamForm.addEventListener('submit', handleFormSubmit);
    cancelBtn.addEventListener('click', cancelEditing);
    loadTableBtn.addEventListener('click', () => {
        const tableId = tableIdInput.value.trim();
        if (tableId) {
            loadTableFromFirebase(tableId);
        } else {
            alert('Por favor ingrese un ID de tabla válido');
        }
    });
    
    createTableBtn.addEventListener('click', createNewTable);
    copyLinkBtn.addEventListener('click', copyShareLink);

    // Validación de partidos jugados
    const playedInput = document.getElementById('team-played');
    const wonInput = document.getElementById('team-won');
    const drawnInput = document.getElementById('team-drawn');
    const lostInput = document.getElementById('team-lost');

    [wonInput, drawnInput, lostInput].forEach(input => {
        input.addEventListener('input', () => validateMatchCounts());
    });

    playedInput.addEventListener('input', () => {
        const played = parseInt(playedInput.value) || 0;
        const won = parseInt(wonInput.value) || 0;
        const drawn = parseInt(drawnInput.value) || 0;
        const lost = parseInt(lostInput.value) || 0;

        // Si el usuario cambia PJ, ajustar PP para mantener la ecuación PJ = PG + PE + PP
        lostInput.value = Math.max(0, played - won - drawn);
    });
});

// Función para validar que PJ = PG + PE + PP
function validateMatchCounts() {
    const playedInput = document.getElementById('team-played');
    const wonInput = document.getElementById('team-won');
    const drawnInput = document.getElementById('team-drawn');
    const lostInput = document.getElementById('team-lost');

    const played = parseInt(playedInput.value) || 0;
    const won = parseInt(wonInput.value) || 0;
    const drawn = parseInt(drawnInput.value) || 0;
    const lost = parseInt(lostInput.value) || 0;

    const calculatedPlayed = won + drawn + lost;
    
    // Actualizar PJ si los otros valores suman más
    if (calculatedPlayed !== played) {
        playedInput.value = calculatedPlayed;
    }
}

// Manejar envío del formulario
function handleFormSubmit(e) {
    e.preventDefault();
    
    const teamNameInput = document.getElementById('team-name');
    const playedInput = document.getElementById('team-played');
    const wonInput = document.getElementById('team-won');
    const drawnInput = document.getElementById('team-drawn');
    const lostInput = document.getElementById('team-lost');
    const gfInput = document.getElementById('team-gf');
    const gaInput = document.getElementById('team-ga');
    const teamIdInput = document.getElementById('team-id');
    
    // Validar datos
    const name = teamNameInput.value.trim();
    const played = parseInt(playedInput.value) || 0;
    const won = parseInt(wonInput.value) || 0;
    const drawn = parseInt(drawnInput.value) || 0;
    const lost = parseInt(lostInput.value) || 0;
    const gf = parseInt(gfInput.value) || 0;
    const ga = parseInt(gaInput.value) || 0;
    
    if (!name) {
        alert('Por favor ingrese el nombre del equipo');
        return;
    }
    
    // Validar que PJ = PG + PE + PP
    if (played !== (won + drawn + lost)) {
        alert('La suma de partidos ganados, empatados y perdidos debe ser igual a partidos jugados');
        return;
    }
    
    // Calcular diferencia de goles y puntos
    const gd = gf - ga;
    const points = (won * 3) + drawn;
    
    const teamData = {
        id: editingTeamId || Date.now().toString(),
        name,
        played,
        won,
        drawn,
        lost,
        gf,
        ga,
        gd,
        points
    };
    
    if (editingTeamId) {
        // Actualizar equipo existente
        const index = teams.findIndex(team => team.id === editingTeamId);
        if (index !== -1) {
            teams[index] = teamData;
        }
        editingTeamId = null;
        document.getElementById('submit-btn').textContent = 'Agregar Equipo';
        document.getElementById('cancel-btn').style.display = 'none';
    } else {
        // Agregar nuevo equipo
        teams.push(teamData);
    }
    
    // Guardar y actualizar tabla
    saveTeams();
    renderTable();
    
    // Si tenemos un ID de tabla en Firebase, actualizar los datos allí también
    if (currentTableId) {
        saveTeamsToFirebase(currentTableId);
    }
    
    // Limpiar formulario
    teamForm.reset();
}

// Cancelar edición
function cancelEditing() {
    editingTeamId = null;
    document.getElementById('team-form').reset();
    document.getElementById('submit-btn').textContent = 'Agregar Equipo';
    document.getElementById('cancel-btn').style.display = 'none';
}

// Editar equipo
function editTeam(id) {
    const team = teams.find(team => team.id === id);
    if (!team) return;
    
    editingTeamId = id;
    
    document.getElementById('team-name').value = team.name;
    document.getElementById('team-played').value = team.played;
    document.getElementById('team-won').value = team.won;
    document.getElementById('team-drawn').value = team.drawn;
    document.getElementById('team-lost').value = team.lost;
    document.getElementById('team-gf').value = team.gf;
    document.getElementById('team-ga').value = team.ga;
    document.getElementById('team-id').value = team.id;
    
    document.getElementById('submit-btn').textContent = 'Actualizar Equipo';
    document.getElementById('cancel-btn').style.display = 'inline-block';
    
    // Scroll al formulario
    document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
}

// Eliminar equipo
function deleteTeam(id) {
    if (confirm('¿Está seguro de que desea eliminar este equipo?')) {
        teams = teams.filter(team => team.id !== id);
        saveTeams();
        renderTable();
        
        // Si estábamos editando este equipo, cancelar la edición
        if (editingTeamId === id) {
            cancelEditing();
        }
        
        // Si tenemos un ID de tabla en Firebase, actualizar los datos allí también
        if (currentTableId) {
            saveTeamsToFirebase(currentTableId);
        }
    }
}

// Renderizar tabla
function renderTable() {
    const tableBody = document.getElementById('standings-body');
    tableBody.innerHTML = '';
    
    // Ordenar equipos por puntos (descendente), luego por diferencia de goles
    const sortedTeams = [...teams].sort((a, b) => {
        if (a.points !== b.points) {
            return b.points - a.points; // Ordenar por puntos (descendente)
        } else if (a.gd !== b.gd) {
            return b.gd - a.gd; // Desempate por diferencia de goles
        } else {
            return b.gf - a.gf; // Desempate por goles a favor
        }
    });
    
    sortedTeams.forEach((team, index) => {
        const position = index + 1;
        const row = document.createElement('tr');
        
        // Agregar clases para destacar posiciones
        if (position === 1) row.classList.add('position-1');
        if (position === 2) row.classList.add('position-2');
        if (position === 3) row.classList.add('position-3');
        
        // Ejemplo: primeros 4 en zona de clasificación
        if (position <= 4) row.classList.add('qualification-zone');
        
        // Ejemplo: últimos 3 en zona de descenso
        if (position > sortedTeams.length - 3 && sortedTeams.length > 3) {
            row.classList.add('relegation-zone');
        }
        
        row.innerHTML = `
            <td>${position}</td>
            <td>${team.name}</td>
            <td>${team.played}</td>
            <td>${team.won}</td>
            <td>${team.drawn}</td>
            <td>${team.lost}</td>
            <td>${team.gf}</td>
            <td>${team.ga}</td>
            <td>${team.gd}</td>
            <td><strong>${team.points}</strong></td>
            <td>
                <button class="action-btn edit-btn" onclick="editTeam('${team.id}')">Editar</button>
                <button class="action-btn delete-btn" onclick="deleteTeam('${team.id}')">Eliminar</button>
            </td>
        `;
        
        tableBody.appendChild(row);
    });
}

// Guardar equipos en localStorage
function saveTeams() {
    localStorage.setItem('footballStandings', JSON.stringify(teams));
}

// Cargar equipos desde localStorage
function loadTeams() {
    const savedTeams = localStorage.getItem('footballStandings');
    if (savedTeams) {
        teams = JSON.parse(savedTeams);
        renderTable();
    }
}

// Guardar equipos en Firebase
function saveTeamsToFirebase(tableId) {
    if (!tableId) return;
    
    currentTableId = tableId;
    
    // Verificar si Firebase está disponible
    if (!database) {
        console.warn("Firebase no está disponible, no se puede guardar en línea");
        alert("No se puede guardar en línea porque Firebase no está disponible");
        return false;
    }
    
    // Guardar los datos en Firebase
    database.ref('tables/' + tableId).set({
        teams: teams,
        lastUpdated: new Date().toISOString()
    })
    .then(() => {
        // Mostrar el contenedor de enlace para compartir
        document.getElementById('share-link-container').style.display = 'block';
        
        // Generar y mostrar el enlace para compartir
        const shareLink = `${window.location.origin}${window.location.pathname}?id=${tableId}`;
        document.getElementById('share-link').value = shareLink;
    })
    .catch((error) => {
        console.error("Error al guardar en Firebase: ", error);
        alert("Error al guardar la tabla en línea. Por favor intente nuevamente.");
    });
    
    return true;
}

// Cargar equipos desde Firebase
function loadTableFromFirebase(tableId) {
    if (!tableId) return;
    
    // Verificar si Firebase está disponible
    if (!database) {
        console.warn("Firebase no está disponible, no se puede cargar desde línea");
        alert("No se puede cargar la tabla desde línea porque Firebase no está disponible. Se usarán datos locales si existen.");
        loadTeams(); // Intentar cargar desde localStorage
        return false;
    }
    
    database.ref('tables/' + tableId).once('value')
        .then((snapshot) => {
            const data = snapshot.val();
            if (data && data.teams) {
                teams = data.teams;
                currentTableId = tableId;
                
                // Actualizar la tabla
                renderTable();
                
                // Mostrar el contenedor de enlace para compartir
                document.getElementById('share-link-container').style.display = 'block';
                
                // Generar y mostrar el enlace para compartir
                const shareLink = `${window.location.origin}${window.location.pathname}?id=${tableId}`;
                document.getElementById('share-link').value = shareLink;
                
                // Guardar también en localStorage como respaldo
                saveTeams();
                return true;
            } else {
                alert("No se encontró la tabla con el ID proporcionado.");
                return false;
            }
        })
        .catch((error) => {
            console.error("Error al cargar desde Firebase: ", error);
            alert("Error al cargar la tabla. Por favor intente nuevamente.");
            return false;
        });
}

// Función para exportar la tabla a HTML estático
function exportToHTML() {
    // Crear una versión estática de la tabla actual
    const tableHTML = document.getElementById('standings-table').outerHTML;
    
    // Crear un documento HTML completo
    const htmlContent = `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Tabla de Posiciones de Fútbol</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            max-width: 1000px;
            margin: 0 auto;
            padding: 20px;
        }
        h1 {
            color: #2c3e50;
            text-align: center;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }
        th, td {
            padding: 10px;
            text-align: center;
            border: 1px solid #ddd;
        }
        th {
            background-color: #3498db;
            color: white;
        }
        tr:nth-child(even) {
            background-color: #f2f2f2;
        }
        tr:hover {
            background-color: #e9f7fe;
        }
        .pos-1 {
            background-color: #ffd700;
        }
        .pos-2 {
            background-color: #c0c0c0;
        }
        .pos-3 {
            background-color: #cd7f32;
        }
        .qualification {
            background-color: #d4edda;
        }
        .relegation {
            background-color: #f8d7da;
        }
    </style>
</head>
<body>
    <h1>Tabla de Posiciones de Fútbol</h1>
    ${tableHTML}
    <p><small>Tabla generada el ${new Date().toLocaleDateString()} a las ${new Date().toLocaleTimeString()}</small></p>
</body>
</html>
    `;
    
    // Crear un objeto Blob con el contenido HTML
    const blob = new Blob([htmlContent], { type: 'text/html' });
    
    // Crear una URL para el blob
    const url = URL.createObjectURL(blob);
    
    // Configurar el enlace de descarga
    const downloadLink = document.getElementById('download-link');
    downloadLink.href = url;
    downloadLink.download = 'tabla_posiciones.html';
    
    // Simular un clic en el enlace para iniciar la descarga
    downloadLink.click();
    
    // Liberar la URL del objeto
    setTimeout(() => URL.revokeObjectURL(url), 100);
}

// Crear una nueva tabla en Firebase
function createNewTable() {
    // Generar un ID único para la tabla
    const tableId = generateTableId();
    
    // Guardar la tabla actual en Firebase
    saveTeamsToFirebase(tableId);
    
    // Actualizar el campo de ID de tabla
    document.getElementById('table-id').value = tableId;
}

// Generar un ID único para la tabla
function generateTableId() {
    // Generar un ID aleatorio de 8 caracteres
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let id = '';
    for (let i = 0; i < 8; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return id;
}

// Copiar enlace al portapapeles
function copyShareLink() {
    const shareLink = document.getElementById('share-link');
    shareLink.select();
    document.execCommand('copy');
    
    // Cambiar temporalmente el texto del botón para indicar que se copió
    const copyBtn = document.getElementById('copy-link-btn');
    const originalText = copyBtn.textContent;
    copyBtn.textContent = '¡Copiado!';
    
    setTimeout(() => {
        copyBtn.textContent = originalText;
    }, 2000);
}

// Función para probar la funcionalidad de guardar y cargar tablas
function testSaveAndLoadFunctionality() {
    console.log("Iniciando prueba de guardar y cargar tablas...");
    
    // 1. Crear una nueva tabla con datos de prueba
    const testTableId = generateTableId();
    console.log(`ID de tabla de prueba generado: ${testTableId}`);
    
    // 2. Agregar algunos equipos de prueba
    const originalTeams = [...teams]; // Guardar los equipos actuales
    
    teams = [
        {
            id: '101',
            name: 'Equipo Test 1',
            played: 10,
            won: 8,
            drawn: 1,
            lost: 1,
            gf: 20,
            ga: 5,
            gd: 15,
            points: 25
        },
        {
            id: '102',
            name: 'Equipo Test 2',
            played: 10,
            won: 6,
            drawn: 2,
            lost: 2,
            gf: 15,
            ga: 8,
            gd: 7,
            points: 20
        },
        {
            id: '103',
            name: 'Equipo Test 3',
            played: 10,
            won: 4,
            drawn: 3,
            lost: 3,
            gf: 12,
            ga: 10,
            gd: 2,
            points: 15
        }
    ];
    
    // 3. Guardar en Firebase
    console.log("Guardando datos de prueba en Firebase...");
    saveTeamsToFirebase(testTableId);
    
    // 4. Limpiar los datos locales después de un breve retraso
    setTimeout(() => {
        const teamsBackup = [...teams];
        teams = [];
        renderTable();
        console.log("Datos locales limpiados");
        
        // 5. Cargar los datos desde Firebase
        console.log(`Cargando datos desde Firebase con ID: ${testTableId}`);
        loadTableFromFirebase(testTableId);
        
        // 6. Verificar que los datos cargados son correctos después de un breve retraso
        setTimeout(() => {
            console.log("Equipos cargados:", teams);
            
            if (teams.length === 3 && teams[0].name.includes("Test")) {
                console.log("✅ PRUEBA EXITOSA: La funcionalidad de guardar y cargar tablas funciona correctamente");
                alert("Prueba completada con éxito. La funcionalidad de guardar y cargar tablas funciona correctamente.");
            } else {
                console.log("❌ PRUEBA FALLIDA: Los datos cargados no coinciden con los datos guardados");
                alert("Prueba fallida. Los datos cargados no coinciden con los datos guardados.");
                
                // Restaurar los datos de prueba en caso de fallo
                teams = teamsBackup;
                renderTable();
            }
            
            // Opción para restaurar los datos originales
            if (confirm("¿Desea restaurar los datos originales?")) {
                teams = originalTeams;
                renderTable();
                saveTeams();
            }
        }, 2000);
    }, 1000);
}

// Agregar algunos equipos de ejemplo si no hay datos
function addSampleTeams() {
    if (teams.length === 0) {
        teams = [
            {
                id: '1',
                name: 'Barcelona FC',
                played: 10,
                won: 8,
                drawn: 1,
                lost: 1,
                gf: 24,
                ga: 8,
                gd: 16,
                points: 25
            },
            {
                id: '2',
                name: 'Real Madrid',
                played: 10,
                won: 7,
                drawn: 2,
                lost: 1,
                gf: 22,
                ga: 10,
                gd: 12,
                points: 23
            },
            {
                id: '3',
                name: 'Atlético Madrid',
                played: 10,
                won: 6,
                drawn: 3,
                lost: 1,
                gf: 18,
                ga: 7,
                gd: 11,
                points: 21
            },
            {
                id: '4',
                name: 'Sevilla FC',
                played: 10,
                won: 5,
                drawn: 3,
                lost: 2,
                gf: 15,
                ga: 8,
                gd: 7,
                points: 18
            },
            {
                id: '5',
                name: 'Valencia CF',
                played: 10,
                won: 4,
                drawn: 2,
                lost: 4,
                gf: 14,
                ga: 12,
                gd: 2,
                points: 14
            }
        ];
        saveTeams();
        renderTable();
    }
}

// Agregar equipos de ejemplo al cargar la página
window.addEventListener('DOMContentLoaded', () => {
    addSampleTeams();
});