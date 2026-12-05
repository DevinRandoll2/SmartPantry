import { withLambda } from '@netlify/aws-lambda-compat';
import * as firebaseApp from 'firebase-admin/app';
import * as firebaseAuth from 'firebase-admin/auth';
import vision from '@google-cloud/vision';
import visionOcr from '../handlers/vision-ocr.cjs';

// Explicit imports let Netlify trace the SDKs into the function package.
const services = {firebaseApp, firebaseAuth, vision};
export default withLambda(event => visionOcr.handler(event, services));
