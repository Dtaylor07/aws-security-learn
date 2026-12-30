'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');

const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const DEPOSITS_TABLE = (process.env.DYNAMODB_TABLE || '').trim() || null;

const dynamoClient = new DynamoDBClient({ region: AWS_REGION });
const dynamodb = DynamoDBDocumentClient.from(dynamoClient);

module.exports = {
  dynamodb,
  DEPOSITS_TABLE
};
