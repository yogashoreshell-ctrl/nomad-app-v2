const { getAuth } = require("firebase-admin/auth");
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const logger = require("firebase-functions/logger");


admin.initializeApp();

exports.createFirestoreUser = functions.https.onRequest(async (request, response) => {
    response.set('Access-Control-Allow-Origin', '*');
    if (request.method === 'OPTIONS') {
        response.set('Access-Control-Allow-Methods', 'POST');
        response.set('Access-Control-Allow-Headers', 'Content-Type');
        response.set('Access-Control-Max-Age', '3600');
        return response.status(204).send('');
    }

    const { email, password } = request.body.data;
    const firestore = admin.firestore();

    try {
        const userRecord = await getAuth().createUser({ email, password });

        await firestore.collection('users').doc(userRecord.uid).set({
            email: userRecord.email,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        response.status(200).json({ data: { message: "User created successfully." } });

    } catch (error) {
        logger.error('Error creating user:', error);
        response.status(500).json({ error: { message: "An error occurred while creating the user." } });
    }
});

exports.manageTrip = functions.https.onRequest(async (request, response) => {
    // Handle preflight CORS requests
    response.set('Access-Control-Allow-Origin', '*');
    if (request.method === 'OPTIONS') {
        response.set('Access-Control-Allow-Methods', 'POST');
        response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        response.set('Access-Control-Max-Age', '3600');
        return response.status(204).send('');
    }

    const { idToken, data } = request.body.data; // <-- Key change here to get token from body

    if (!idToken) {
        return response.status(401).send("Unauthorized: Missing ID token.");
    }

    let uid;
    try {
        const decodedToken = await admin.auth().verifyIdToken(idToken);
        uid = decodedToken.uid;
    } catch(error) {
        return response.status(401).send("Unauthorized: Invalid ID token.");
    }

    const { tripName, startDate, endDate, tripId } = data;
    const firestore = admin.firestore();

    try {
        if (tripId) {
            const updatedTripData = {
                tripName: tripName,
                startDate: startDate,
                endDate: endDate,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            };
            await firestore.collection('trips').doc(tripId).update(updatedTripData);
            return response.status(200).json({ data: { message: "Trip updated successfully." } });
        } else {
            const newTripData = {
                userId: uid,
                tripName: tripName,
                startDate: startDate,
                endDate: endDate,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            };
            const newTripRef = await firestore.collection('trips').add(newTripData);
            return response.status(200).json({ data: { tripId: newTripRef.id, message: "Trip created successfully." } });
        }
    } catch (error) {
        logger.error("Error managing trip:", error);
        return response.status(500).json({ error: { message: "An error occurred while managing the trip." } });
    }
});

exports.processFlightIngestion = functions.https.onRequest(async (request, response) => {
    response.set('Access-Control-Allow-Origin', '*');
    if (request.method === 'OPTIONS') {
        response.set('Access-Control-Allow-Methods', 'POST');
        response.set('Access-Control-Allow-Headers', 'Content-Type, Authorization'); // <-- ADDED 'Authorization'
        response.set('Access-Control-Max-Age', '3600');
        response.status(204).send('');
        return;
    }
    
    const firestore = admin.firestore();
    const batch = firestore.batch();

    try {
        const { flights } = request.body.data;
        logger.info(`Received a request to ingest ${flights.length} flights.`);

        if (!flights || !Array.isArray(flights)) {
            response.status(400).json({ error: { message: "Bad Request: 'flights' data not found or is not an array." } });
            return;
        }

        flights.forEach((flight, index) => {
            const processedFlight = {
                airline: flight.Airline.split(" -")[0],
                flightNumber: flight.Airline.split(" -")[1],
                origin: flight.Origin,
                scheduledTime: flight.Scheduled,
                estimatedTime: flight["Actual/Estimated"],
                status: flight["Actual/Estimated"].includes("Estimated") ? "Estimated" : "Actual",
                scrapedAt: admin.firestore.FieldValue.serverTimestamp()
            };
            logger.info(`Adding document for flight ${index + 1} to the batch.`);

            const docRef = firestore.collection('processedFlights').doc();
            batch.set(docRef, processedFlight);
        });

        logger.info('Committing the batch write to Firestore.');
        await batch.commit();
        logger.info('Batch committed successfully!');

        logger.info('Successfully ingested and processed scraped flight data.');
        response.status(200).json({ data: { message: "Flight data processed successfully." } });

    } catch (error) {
        logger.error('Error ingesting scraped flight data:', error);
        response.status(500).json({ error: { message: "An error occurred while ingesting the data." } });
    }
});